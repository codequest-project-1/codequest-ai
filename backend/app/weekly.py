"""Rotating authored quests, selected by the server's Monday-based IST week."""
from datetime import timedelta


def quest():
    from .engagement import today
    now = today()
    start = now-timedelta(days=now.weekday())
    number = start.toordinal()//7
    seed = number%11+3
    kind = number%4
    if kind == 0:
        chapter, title = 'variables','Weekly bonus delivery'
        task = f'Start with points = {seed}. Add a bonus of 7 and print the updated points.'
        starter = f'points = {seed}\n# Add the bonus and display points\n'
        code = f'points = {seed}\npoints += 7\nprint(points)\n'
        name, values, outputs = 'points',[seed,0,-7],[str(seed+7),'7','0']
        hints = ['Store the updated value before displaying it.','Add seven to points, then print the stored result.']
    elif kind == 1:
        chapter, title = 'conditions','Weekly gatekeeper'
        task = f'Start with energy = {seed}. Print Ready if energy is at least 6; otherwise print Recharge.'
        starter = f'energy = {seed}\n# Choose the correct message\n'
        code = f'energy = {seed}\nif energy >= 6:\n    print("Ready")\nelse:\n    print("Recharge")\n'
        name, values, outputs = 'energy',[seed,6,0],['Ready' if seed>=6 else 'Recharge','Ready','Recharge']
        hints = ['Check the threshold itself as well as values on either side.','Use a comparison and two branches.']
    elif kind == 2:
        chapter, title = 'loops','Weekly staircase total'
        task = f'Start with limit = {seed}. Use a for loop to add whole numbers from 1 through limit and print the total.'
        starter = f'limit = {seed}\n# Accumulate a total with a for loop\n'
        code = f'limit = {seed}\ntotal = 0\nfor number in range(1, limit + 1):\n    total += number\nprint(total)\n'
        name, values, outputs = 'limit',[seed,1,0],[str(seed*(seed+1)//2),'1','0']
        hints = ['Predict the range values and update a running total.','The stop bound must be one above the inclusive limit.']
    else:
        chapter, title = 'dictionaries','Weekly supply count'
        task = f'Start with bag = {{"keys": {seed}, "maps": 2}}. Sum every count in the dictionary and print the total. An empty bag should produce zero.'
        starter = f'bag = {{"keys": {seed}, "maps": 2}}\n# Sum the counts\n'
        code = f'bag = {{"keys": {seed}, "maps": 2}}\ntotal = 0\nfor count in bag.values():\n    total += count\nprint(total)\n'
        name, values, outputs = 'bag',[{'keys':seed,'maps':2},{},{'keys':1}],[str(seed+2),'0','1']
        hints = ['A dictionary can supply its values directly.','Start a total at zero and add each count.']
    challenge = {'id':'weekly-'+start.isoformat(),'chapter_id':chapter,'title':title,'task':task,
                 'starter':starter,'expected':outputs[0],'hints':hints}
    tests = [{'inputs':{name:value},'expected':output} for value,output in zip(values,outputs)]
    explanations = [
        ['Store the supplied starting points.','Read the old points, add seven, and store the new result.','Display the updated value.'],
        ['Store the supplied energy.','Check whether energy is at least six, including the exact boundary.','Print Ready only when the comparison is True.','Introduce the alternative branch for a False comparison.','Print Recharge when energy is below the threshold.'],
        ['Store the supplied inclusive limit.','Start the accumulator at zero, so an empty range has total zero.','Visit numbers from one through limit. Adding one to the stop bound includes limit.','Add the current number to the running total on every iteration.','After the loop finishes, display the final total once.'],
        ['Store the supplied dictionary of item counts.','Initialize the total before the loop.','Visit dictionary values, which contain the counts rather than the item names.','Add each count to the total. An empty dictionary causes zero iterations.','Display the final count after the loop.'],
    ][kind]
    solution = {'code':code,'summary':'Use the requested Python construct to process the supplied input and display the result.',
                'steps':[{'line':index,'text':text} for index,text in enumerate(explanations,1)]}
    return {'challenge':challenge,'tests':tests,'solution':solution,'week_start':start.isoformat(),
            'next_week':(start+timedelta(days=7)).isoformat(),'timezone':'IST',
            'description':'One authored quest per week. Four quest types rotate with changing values. Up to 30 XP once per weekly quest.'}
