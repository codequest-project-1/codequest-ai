"""Trusted authored course shared with the frontend; never learner source."""
import json
from pathlib import Path

COURSE = json.loads((Path(__file__).resolve().parents[2] / 'frontend/src/data/course.json').read_text(encoding='utf-8'))
ORDER = [lesson['id'] for lesson in COURSE]
ANSWERS = {lesson['id']: [question['correct'] for question in lesson['questions']] for lesson in COURSE}
