"""Container-only entrypoint; learner code never runs in either API process."""
import ast
import contextlib
import io
import json
import sys


class Unsupported(Exception):
    pass


class TraceLimit(Exception):
    pass


def validate(tree):
    allowed = (ast.Module, ast.Assign, ast.AugAssign, ast.Name, ast.Load, ast.Store,
               ast.Constant, ast.BinOp, ast.UnaryOp, ast.BoolOp, ast.Compare,
               ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod,
               ast.USub, ast.UAdd, ast.Not, ast.And, ast.Or,
               ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE,
               ast.If, ast.For, ast.While, ast.Expr, ast.Call)
    nodes = list(ast.walk(tree))
    if len(nodes) > 400:
        raise Unsupported('This example is too large to visualize. Try a shorter program.')
    names = set()
    statement_lines = set()
    for node in nodes:
        if isinstance(node, ast.stmt):
            if node.lineno in statement_lines:
                raise Unsupported('Put each statement on its own line, including indented blocks.')
            statement_lines.add(node.lineno)
        if not isinstance(node, allowed):
            raise Unsupported(f'{type(node).__name__} is not supported yet. Use assignments, arithmetic, if/else, range or while loops and print.')
        if isinstance(node, ast.Name):
            if node.id.startswith('_') or len(node.id) > 32:
                raise Unsupported('Use simple variable names of at most 32 characters.')
            if isinstance(node.ctx, ast.Store):
                if node.id in {'print', 'range'}:
                    raise Unsupported('Keep print and range available as built-in functions.')
                names.add(node.id)
        if isinstance(node, ast.Constant) and (type(node.value) not in (int, float, str, bool, type(None)) or len(str(node.value)) > 100):
            raise Unsupported('Use short text, numbers, booleans or None in this visualization.')
        if isinstance(node, ast.Assign) and (len(node.targets) != 1 or not isinstance(node.targets[0], ast.Name)):
            raise Unsupported('Assign one simple variable at a time.')
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in {'print', 'range'} or node.keywords or len(node.args) > 4:
                raise Unsupported('Only print(...) and range(...) calls without keyword arguments are supported.')
        if isinstance(node, ast.For) and (not isinstance(node.target, ast.Name) or not isinstance(node.iter, ast.Call) or not isinstance(node.iter.func, ast.Name) or node.iter.func.id != 'range' or node.orelse):
            raise Unsupported('Use a simple for variable in range(...) loop without a loop else block.')
        if isinstance(node, ast.While) and node.orelse:
            raise Unsupported('Use a simple while loop without a loop else block. Break and continue are not visualized yet.')
    if len(names) > 8:
        raise Unsupported('Visualize at most eight variables at a time.')


def snapshot(environment):
    result = {}
    for name, value in environment.items():
        if name.startswith('_'):
            continue
        if type(value) is int and value.bit_length() > 256:
            result[name] = '<large integer>'
        elif type(value) in (int, float, str, bool, type(None)):
            rendered = repr(value)
            result[name] = rendered if len(rendered) <= 64 else rendered[:61] + '...'
        else:
            result[name] = f'<{type(value).__name__}>'
    return result


class Output(io.StringIO):
    def write(self, text):
        if self.tell() + len(text) > 2000:
            raise TraceLimit('Visualization stopped at the 2,000-character output limit.')
        return super().write(text)


def trace_program(source):
    frames, output = [], Output()
    previous = None
    environment = {'__name__': '__main__'}
    try:
        tree = ast.parse(source, filename='main.py')
        validate(tree)
    except (SyntaxError, Unsupported) as exc:
        return {'status':'unsupported' if isinstance(exc, Unsupported) else 'error', 'frames':[], 'message':str(exc), 'stdout':'', 'error':str(exc)}
    statements = {node.lineno:node for node in ast.walk(tree) if isinstance(node, ast.stmt)}

    def record(next_line=None, failed=False):
        if previous is None:
            return
        if len(frames) >= 60:
            raise TraceLimit('Visualization stopped after 60 steps. Try a smaller loop.')
        node = statements.get(previous)
        values = snapshot(environment)
        before = frames[-1]['variables'] if frames else {}
        changed = [key for key in values if before.get(key) != values[key]]
        explanation = 'This line finished. Continue to follow the program.'
        if isinstance(node, (ast.Assign, ast.AugAssign)):
            explanation = ('Stored a value: ' + ', '.join(f'{key} = {values[key]}' for key in changed)) if changed else 'Assignment finished; the stored values are unchanged.'
        elif isinstance(node, ast.If):
            chosen = next_line == node.body[0].lineno
            explanation = f'The condition is {"True" if chosen else "False"}; Python follows the matching branch.'
        elif isinstance(node, ast.For):
            explanation = f'Next loop iteration: {node.target.id} = {values.get(node.target.id, "?")}.' if next_line == node.body[0].lineno else 'The range is exhausted; the loop finishes.'
        elif isinstance(node, ast.While):
            explanation = 'The while condition is True; Python enters the loop body.' if next_line == node.body[0].lineno else 'The while condition is False; the loop finishes without another repetition.'
        elif isinstance(node, ast.Expr):
            explanation = 'The expression finished. Any printed text appears in output.'
        if failed:
            explanation = 'Python stopped on this line. Inspect the error below.'
        item = {'line':previous,'variables':values,'changed':changed,'stdout':output.getvalue(), 'explanation':explanation}
        if sum(len(json.dumps(frame).encode()) for frame in frames) + len(json.dumps(item).encode()) > 57000:
            raise TraceLimit('Visualization reached its snapshot-size limit. Try less output or a shorter loop.')
        frames.append(item)

    def tracer(frame, event, arg):
        nonlocal previous
        if frame.f_code.co_filename != 'main.py' or frame.f_code.co_name != '<module>':
            return None
        if event == 'line':
            record(frame.f_lineno)
            previous = frame.f_lineno
        return tracer

    status, message, error = 'ok', 'Program finished.', ''
    try:
        with contextlib.redirect_stdout(output):
            sys.settrace(tracer)
            exec(compile(tree, 'main.py', 'exec'), environment)
    except TraceLimit as exc:
        status, message = 'limit', str(exc)
    except BaseException as exc:
        status, message, error = 'error', 'The program stopped with a Python error.', f'{type(exc).__name__}: {exc}'
    finally:
        sys.settrace(None)
    if status != 'limit':
        try:
            record(failed=status == 'error')
        except TraceLimit as exc:
            status, message = 'limit', str(exc)
    return {'status':status,'frames':frames,'message':message,'stdout':output.getvalue(),'error':error}


def check_program(source, cases):
    """All parsing, substitution and learner execution happen inside Docker.

    These transparent educational checks are not an anti-cheating boundary.
    Each case gets fresh globals. Docker still bounds the entire check request.
    """
    results = []
    for case in cases:
        output = Output()
        error = ''
        try:
            tree = ast.parse(source, filename='main.py')
            remaining = dict(case.get('inputs', {}))
            for node in tree.body:
                if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name) and node.targets[0].id in remaining:
                    value = remaining.pop(node.targets[0].id)
                    node.value = ast.copy_location(ast.parse(repr(value), mode='eval').body, node.value)
            if remaining:
                raise ValueError('Keep a top-level starting assignment for: ' + ', '.join(remaining))
            environment = {'__name__':'__main__'}
            ast.fix_missing_locations(tree)
            with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
                exec(compile(tree, 'main.py', 'exec'), environment)
                if case.get('call'):
                    # Function exercises check the returned value, separately
                    # from the script's example print.
                    output.seek(0)
                    output.truncate()
                    call = case['call']
                    print(environment[call['name']](*call['args']))
        except BaseException as exc:
            error = f'{type(exc).__name__}: {exc}'[:1000]
        actual = output.getvalue()
        results.append({'stdout': actual, 'error': error, 'passed': not error and actual.strip() == case['expected'].strip()})
    return {'cases':results}


def main():
    request = json.loads(sys.stdin.read())
    if request.get('cases'):
        print(json.dumps(check_program(request['code'], request['cases'])))
    elif request.get('trace'):
        print(json.dumps(trace_program(request['code'])))
    else:
        exec(compile(request['code'], 'main.py', 'exec'), {'__name__':'__main__'})


if __name__ == '__main__':
    main()
