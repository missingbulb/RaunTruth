"""dev/tools/build/style_diff.py: two recordings of how the pages look compared exactly, a property moved by any amount a
difference, a value left out as the tag's own in one recording and written in the other compared by what it is; the
noise of two runs of the same code kept as a mask that hides it and nothing else; pictures compared pixel for pixel."""
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dev', 'tools', 'build'))
import style_diff  # noqa: E402  (dev/tools/build/ is not a package)

PLAIN = {'div': ['display:block', 'opacity:1'], 'p': ['display:block', 'opacity:1']}


def recording(top, view, elements, dom=('/html[0] @lang=en',)):
    d = top / view
    d.mkdir(parents=True)
    (d / 'styles.json').write_text(json.dumps({'plain': PLAIN, 'elements': elements}))
    (d / 'dom.txt').write_text('\n'.join(dom) + '\n')
    return top


def same(tmp_path, name):
    return recording(tmp_path / name, 'acme', {'/html[0]/body[0]/div#a': {'': ['color:rgb(1, 2, 3)']},
                                              '/html[0]/body[0]/p[0]': {'': [], '::before': ['content:"x"']}})


def test_two_recordings_of_the_same_looks_differ_nowhere(tmp_path):
    assert style_diff.differences(same(tmp_path, 'a'), same(tmp_path, 'b')) == []
    assert style_diff.main([str(tmp_path / 'a'), str(tmp_path / 'b')]) == 0


def test_one_property_moved_is_a_difference(tmp_path, capsys):
    b = recording(tmp_path / 'b', 'acme', {'/html[0]/body[0]/div#a': {'': ['color:rgb(1, 2, 4)']},
                                          '/html[0]/body[0]/p[0]': {'': ['opacity:0.99'], '::before': ['content:"x"']}})
    assert style_diff.differences(same(tmp_path, 'a'), b) == [
        ('acme', '/html[0]/body[0]/div#a', 'color', 'rgb(1, 2, 3)', 'rgb(1, 2, 4)'),
        ('acme', '/html[0]/body[0]/p[0]', 'opacity', '1', '0.99')]
    assert style_diff.main([str(tmp_path / 'a'), str(b)]) == 1
    assert '2 differences' in capsys.readouterr().out


def test_the_tags_own_value_written_out_is_no_difference(tmp_path):
    b = recording(tmp_path / 'b', 'acme', {'/html[0]/body[0]/div#a': {'': ['color:rgb(1, 2, 3)', 'display:block']},
                                          '/html[0]/body[0]/p[0]': {'': [], '::before': ['content:"x"']}})
    assert style_diff.differences(same(tmp_path, 'a'), b) == []


def test_an_address_on_the_test_server_is_the_same_whatever_its_port(tmp_path):
    at = lambda name, port: recording(tmp_path / name, 'acme', {'/html[0]/body[0]/div#a': {'': [f'background-image:url("http://127.0.0.1:{port}/a.svg")']}},
                                      dom=(f'/html[0]/body[0]/img[0] @src=http://127.0.0.1:{port}/a.svg',))
    assert style_diff.differences(at('a', 34909), at('b', 37583)) == []
    moved = recording(tmp_path / 'c', 'acme', {'/html[0]/body[0]/div#a': {'': ['background-image:url("http://127.0.0.1:1/b.svg")']}},
                      dom=('/html[0]/body[0]/img[0] @src=http://127.0.0.1:1/a.svg',))
    assert [d[2] for d in style_diff.differences(tmp_path / 'a', moved)] == ['background-image']


def test_a_time_taken_said_in_the_page_is_the_same_whatever_it_took(tmp_path):
    status = '/html[0]/body[0]/footer#statusbar/span#status text='
    a = recording(tmp_path / 'a', 'acme', {}, dom=(status + 'Drawn: 6 vessels, in 0.1 s.', '/html[0] @data-help=took 40 ms'))
    b = recording(tmp_path / 'b', 'acme', {}, dom=(status + 'Drawn: 6 vessels, in 12.3 s.', '/html[0] @data-help=took 7 ms'))
    assert style_diff.differences(a, b) == []
    # a count, or a number of another unit, is no time taken
    c = recording(tmp_path / 'c', 'acme', {}, dom=(status + 'Drawn: 7 vessels, in 0.1 s.', '/html[0] @data-help=took 40 ms'))
    d = recording(tmp_path / 'd', 'acme', {}, dom=(status + 'Drawn: 6 vessels, in 0.1 s.', '/html[0] @data-help=took 40 px'))
    assert [x[2] for x in style_diff.differences(a, c)] == ['dom text']
    assert [x[2] for x in style_diff.differences(a, d)] == ['dom @data-help']


def test_what_is_drawn_or_recorded_in_one_alone_is_a_difference(tmp_path):
    b = recording(tmp_path / 'b', 'acme', {'/html[0]/body[0]/div#a': {'': ['color:rgb(1, 2, 3)']},
                                          '/html[0]/body[0]/p[0]': {'': []}}, dom=('/html[0] @lang=he',))
    recording(b, 'setup', {})
    assert style_diff.differences(same(tmp_path, 'a'), b) == [
        ('acme', '/html[0]/body[0]/p[0]::before', 'element', 'drawn', '(none)'),
        ('acme', '/html[0]', 'dom @lang', '@lang=en', '@lang=he'),
        ('setup', '', 'view', '(none)', 'recorded')]


def test_the_mask_hides_the_noise_of_two_runs_and_nothing_else(tmp_path, capsys):
    noisy = lambda name, c, o: recording(tmp_path / name, 'acme', {'/html[0]/body[0]/div#a': {'': [f'color:{c}', f'opacity:{o}']}})
    a, b, now = noisy('a', 'red', '1'), noisy('b', 'blue', '1'), noisy('now', 'green', '0.5')
    mask = tmp_path / 'mask.json'
    assert style_diff.main([str(a), str(b), '--write-mask', str(mask)]) == 0
    assert 'mask acme: 1 of 1 elements (100.00%)' in capsys.readouterr().out
    assert style_diff.main([str(a), str(now), '--mask', str(mask)]) == 1
    assert capsys.readouterr().out.splitlines() == ['acme /html[0]/body[0]/div#a opacity: 1 -> 0.5', 'stylesheet links are not compared', '1 differences']


def test_pictures_are_compared_pixel_for_pixel(tmp_path):
    for d in 'ab':
        (tmp_path / d).mkdir()
        Image.new('RGB', (4, 3), 'white').save(tmp_path / d / 'one.png')
        Image.new('RGB', (4, 3), 'white').save(tmp_path / d / 'two.png')
    assert style_diff.main(['--pixels', str(tmp_path / 'a'), str(tmp_path / 'b')]) == 0
    moved = Image.new('RGB', (4, 3), 'white')
    moved.putpixel((2, 1), (255, 255, 254))
    moved.save(tmp_path / 'b' / 'two.png')
    assert style_diff.pixels(str(tmp_path / 'a'), str(tmp_path / 'b')) == [('two.png', 'pixels differ within (2, 1, 3, 2)')]


def test_the_stylesheets_a_page_links_are_left_to_the_guards_of_its_link_lines(tmp_path, capsys):
    linked = lambda name, *sheets: recording(tmp_path / name, 'acme', {'/html[0]/body[0]/div#a': {'': ['color:red']}}, dom=(
        '/html[0]/head[0]/link#favicon @href=icon.svg', '/html[0]/head[0]/link#favicon @rel=icon',
        *(line for i, s in enumerate(sheets) for line in (f'/html[0]/head[0]/link[{i}] @href={s}', f'/html[0]/head[0]/link[{i}] @rel=stylesheet'))))
    assert style_diff.differences(linked('a', 'shared/style.css', 'study.css'), linked('b', 'base/tokens.css', 'base/base.css', 'study.css')) == []
    assert style_diff.main([str(tmp_path / 'a'), str(tmp_path / 'b')]) == 0
    assert 'stylesheet links are not compared' in capsys.readouterr().out
    icon = recording(tmp_path / 'c', 'acme', {'/html[0]/body[0]/div#a': {'': ['color:red']}}, dom=(
        '/html[0]/head[0]/link#favicon @href=other.svg', '/html[0]/head[0]/link#favicon @rel=icon',
        '/html[0]/head[0]/link[0] @href=shared/style.css', '/html[0]/head[0]/link[0] @rel=stylesheet'))
    assert [d[1:3] for d in style_diff.differences(tmp_path / 'a', icon)] == [('/html[0]/head[0]/link#favicon', 'dom @href')]


def test_a_mask_naming_views_by_a_pattern_hides_that_noise_in_every_view_it_matches_and_no_other(tmp_path, capsys):
    bar = '/html[0]/body[0]/footer#statusbar/span#sb-res'
    width = lambda name, view, w: recording(tmp_path / name, view, {bar: {'': [f'width:{w}px', 'color:red']}})
    for view in ('acme~hover', 'acme-view~edit-history~hover', 'acme~focus'):
        width('a', view, 40), width('b', view, 52)
    width('b', 'acme~active', 41), width('a', 'acme~active', 40)
    mask = tmp_path / 'mask.json'
    mask.write_text(json.dumps({'*~hover': {bar: ['width']}, '*~active': {bar: ['width']}}))
    assert style_diff.main([str(tmp_path / 'a'), str(tmp_path / 'b'), '--mask', str(mask)]) == 1
    assert capsys.readouterr().out.splitlines() == [f'acme~focus {bar} width: 40px -> 52px', 'stylesheet links are not compared', '1 differences']
