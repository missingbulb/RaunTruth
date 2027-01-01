"""req/shell/account/settings-carried: a person's settings carried between their computers and the clouds of their accounts, in
every order of signing in there is, wrong answers undone, under Node with no page (settings_carried_cases.mjs); and
req/shell/study/own-list: their list of studies carried with them, its copies merged."""
import os

import pytest
from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))
CASES = os.path.join(HERE, 'settings_carried_cases.mjs')


def test_settings_carried_in_every_order():
    run_driver(CASES)


def test_the_list_of_studies_carried_and_merged_in_every_order():
    run_driver(CASES, 'the list of studies')


@pytest.mark.unsupported(issue=1884, why='accounts joined, and a different one of them used on each computer')
def test_a_different_account_on_each_computer():
    run_driver(CASES, 'a different account on each computer')


@pytest.mark.unsupported(issue=1884, why="one setting changed on two computers, neither having seen the other's change, one's clock wrong")
def test_a_wrong_clock_where_neither_had_seen_the_others():
    run_driver(CASES, "a wrong clock where neither had seen the other's")


@pytest.mark.unsupported(issue=1884, why='accounts joined by mistake and parted on a computer the other person never uses again')
def test_a_wrong_answer_undone_where_the_other_never_signs_in_again():
    run_driver(CASES, 'a wrong answer undone where the other never signs in again')
