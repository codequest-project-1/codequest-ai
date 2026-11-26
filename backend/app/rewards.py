from .course import ORDER, ANSWERS


def complete(lesson, progress):
    item = progress.get(lesson, {})
    return item.get('read') is True and all(q in item.get('passed', []) for q in range(len(ANSWERS[lesson])))


def unlocked(lesson, progress):
    index = ORDER.index(lesson)
    # Preserve access to lessons already started before sequential unlocking.
    return index == 0 or bool(progress.get(lesson)) or complete(ORDER[index-1], progress)


def rewards(progress):
    done = [lesson for lesson in ORDER if complete(lesson, progress)]
    xp = 40 * len(done)
    badges = [{'id':key,'title':title,'earned':len(done)>=threshold} for key,title,threshold in [
        ('first','First Quest',1),('three','Building Momentum',3),('five','Python Pathfinder',5),('graduate','Foundations Graduate',len(ORDER))]]
    return {'xp':xp,'level':1+xp//80,'level_xp':xp%80,'next_level_xp':80,'completed':done,'unlocked':[lesson for lesson in ORDER if unlocked(lesson,progress)],'badges':badges}
