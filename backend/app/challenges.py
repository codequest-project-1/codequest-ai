"""Trusted exercise catalog and public test cases."""
import json
from pathlib import Path

CATALOG = json.loads((Path(__file__).parent / 'data/practice.json').read_text(encoding='utf-8'))
CHALLENGES = CATALOG['challenges']
TESTS = CATALOG['tests']

def get_challenge(challenge_id: str):
    if challenge_id.startswith('weekly-'):
        from .weekly import quest
        active = quest()['challenge']
        return active if active['id'] == challenge_id else None
    return next((item for item in CHALLENGES if item['id'] == challenge_id), None)


def get_tests(challenge_id: str):
    if challenge_id.startswith('weekly-'):
        from .weekly import quest
        data = quest()
        if data['challenge']['id'] != challenge_id:
            from fastapi import HTTPException
            raise HTTPException(404, 'The weekly quest changed. Reload to open the current quest.')
        return data['tests']
    return TESTS[challenge_id]
