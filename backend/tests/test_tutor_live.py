"""Opt-in provider smoke check. Requires a real key and uses Groq quota."""
import os
import unittest
from fastapi.testclient import TestClient
from app.main import app
from app import tutor


@unittest.skipUnless(os.getenv('RUN_LIVE_GROQ_TESTS') == '1', 'Live Groq checks require explicit opt-in and a configured key')
class GroqLiveTests(unittest.TestCase):
    def test_beginner_first_clues_for_manual_teaching_review(self):
        self.assertTrue(os.getenv('GROQ_API_KEY'), 'Configure backend/.env first')
        tutor.calls.clear();tutor.daily_calls=0;tutor.cooldown_until=0
        cases=[
            ('variables','score = 10\nprint(scroe)',"NameError: name 'scroe' is not defined"),
            ('conditions','coins = 8\nif coins >= 5\n    print("Enter")','SyntaxError: expected colon'),
            ('loops','total = 0\nfor n in range(1, 3):\n    total += n\nprint(total)',None),
            ('functions','def double(n):\n    print(n * 2)\nprint(double(4))',None),
            ('lists','inventory = ["map"]\nprint(inventory[1])','IndexError: list index out of range'),
            ('dictionaries-practice','bag = {}\nprint(bag["coins"] + 5)',"KeyError: coins"),
        ]
        with TestClient(app,headers={'Origin':'http://127.0.0.1:5173'}) as client:
            for challenge,code,error in cases:
                body={'challenge_id':challenge,'code':code,'level':1,'mode':'explain_error' if error else 'hint'}
                if error:
                    body['execution']={'status':'error','stderr':error,'stdout':''}
                response=client.post('/api/tutor/hint',json=body)
                self.assertEqual(response.status_code,200,response.text)
                answer=response.json()
                self.assertTrue(answer['hint'].strip())
                self.assertNotIn('```',answer['hint'])
                self.assertLessEqual(len((answer['hint']+' '+answer['next_step']).split()),70)
                for fix in ['return n * 2','inventory[0]','bag.get(', 'range(1, 4)']:
                    self.assertNotIn(fix,(answer['hint']+' '+answer['next_step']).lower())
                if challenge=='variables': self.assertNotIn('correct it to score',answer['next_step'].lower())
                if challenge=='lists': self.assertNotIn('use index 0',answer['hint'].lower())
                print(f"\nReview {challenge} ({answer.get('source')}): {answer['concept']}\n{answer['hint']}\nNext step: {answer['next_step']}")
        # A successful API response does not establish teaching accuracy.
        # Review the printed advice against docs/TUTOR.md before marking ready.

    def test_later_hint_levels_and_already_correct_code_for_manual_review(self):
        # Isolate this test's local quota counters, as in other tutor tests.
        # Upstream provider quota still applies and is never bypassed/retried.
        tutor.calls.clear();tutor.daily_calls=0;tutor.cooldown_until=0
        cases=[
            ('loops','total = 0\nfor n in range(1, 3):\n    total += n\nprint(total)',2),
            ('loops','total = 0\nfor n in range(1, 3):\n    total += n\nprint(total)',3),
            ('dictionaries-practice','bag = {}\nprint(bag["coins"] + 5)',1),
            ('variables','score = 10\nscore += 5\nprint(score)',1),
        ]
        with TestClient(app,headers={'Origin':'http://127.0.0.1:5173'}) as client:
            for challenge,code,level in cases:
                body={'challenge_id':challenge,'code':code,'level':level,'mode':'hint'}
                if challenge=='dictionaries-practice':
                    body.update(mode='explain_error',execution={'status':'error','stdout':'','stderr':"KeyError: 'coins'"})
                response=client.post('/api/tutor/hint',json=body)
                self.assertEqual(response.status_code,200,response.text)
                answer=response.json()
                print(f"\nReview {challenge} level {level} ({answer.get('source')}): {answer['hint']}\nNext step: {answer['next_step']}")

    def test_expanded_beginner_techniques_for_manual_review(self):
        tutor.calls.clear();tutor.daily_calls=0;tutor.cooldown_until=0
        cases=[
            ('types','points_text = "12"\nprint(points_text + 5)', 'TypeError: can only concatenate str (not "int") to str'),
            ('strings','name = "  maya  "\nname.strip()\nprint("Hello " + name)', None),
            ('operators','coins = 17\nprint(coins / 5)\nprint(coins % 5)', None),
            ('while-loops','count = 3\nwhile count > 0:\n    print(count)\nprint("Go!")', None),
            ('project','scores = [3, 5, 2]\ntotal = 0\nfor score in scores:\n    total = score\nif total >= 10:\n    print("Quest complete")\nelse:\n    print("Keep exploring")', None),
        ]
        with TestClient(app,headers={'Origin':'http://127.0.0.1:5173'}) as client:
            for challenge,code,error in cases:
                body={'challenge_id':challenge,'code':code,'level':1,'mode':'explain_error' if error else 'hint'}
                if error: body['execution']={'status':'error','stdout':'','stderr':error}
                response=client.post('/api/tutor/hint',json=body)
                self.assertEqual(response.status_code,200,response.text)
                answer=response.json()
                self.assertLessEqual(len((answer['hint']+' '+answer['next_step']).split()),70)
                self.assertNotIn('```',answer['hint'])
                print(f"\nReview {challenge} ({answer.get('source')}): {answer['concept']}\n{answer['hint']}\nNext step: {answer['next_step']}")
