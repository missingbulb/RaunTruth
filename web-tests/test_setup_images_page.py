"""req/setup/images-models, req/setup/batch, req/shell/extractions/summary, req/shell/data/update-previews, req/shell/data/hidden-files: Study Setup's
Images & Models in headless Chromium on TestStudy against a stand-in Google: one row an image with its model from the folders' summaries, chips, the rail's
folders, the detail pane's actions on the selection (setup_images_driver.mjs); the summary Update previews keeps, and the rows a model saved since it shows
(setup_images_summary_driver.mjs)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_images_and_models_lists_each_image_with_its_model_from_the_summaries(answers, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('setup_images_driver.mjs', answers[0], answers[1], str(root))


def test_update_previews_keeps_the_folders_model_summary_and_a_newer_model_shows_what_the_listing_says(answers, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('setup_images_summary_driver.mjs', answers[0], answers[1], str(root))


def test_study_setup_keeps_the_list_still_and_its_headings_on_top_moves_no_card_on_select_offers_no_lock_without_a_model_and_fits_a_phone(answers, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('setup_defects_driver.mjs', answers[0], answers[1], str(root))


def test_tags_and_hidden_tags_are_set_shown_apart_and_edited_study_wide(answers, tmp_path):
    """req/setup/tags-panel, req/shell/data/hidden-tags, req/shell/data/hidden: the tags listed flat and the hidden tags apart with their
    counts, each with a pencil, a bin and an eye and no menu, a click selecting a tag's images; a tag typed into the detail pane's field for
    a selection in one write, a held tag keeping the kind the study holds it as, a failed save kept in the pane; the eye making a tag hidden
    and back; a rename and a take-off-all reaching every record; a folder and a folder of folders tagged from their menus; a card's first
    tag taken off with its other chips kept; and the hide rules of before ended, each image they hid hidden itself
    (setup_tags_driver.mjs)."""
    root = tmp_path / 'drive'
    root.mkdir()
    run('setup_tags_driver.mjs', answers[0], answers[1], str(root))
