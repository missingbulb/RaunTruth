"""TestStudy's logic in the sandbox, on the study page (sandboxed_state_driver.mjs; req/shell/study/sandbox/state,
req/shell/study/sandbox/ground-truth, req/shell/study/sandbox/unanswering): a kept history is replayed by one message,
an undo and a redo by one each, a hover sends no model, all that crosses and all that is refused is tried by a study's own
code in the real frame and worker, a logic started again finds the model as it stood, and what the logic does wrong is
told in the page's log."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# over 3 s: the page is opened eight times, since a kept history is taken up and a study fails only as it comes in
def test_a_replay_is_one_message(answers, png, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('sandboxed_state_driver.mjs', answers[0], answers[1], str(root), png)
