"""req/shell/image/file-info — every property a file carries is listed, whichever of the formats the page opens holds it.

as the page's own reader (web/formats/image_open.js, under Node) reads it: each case writes the property where that
format keeps it, and reads it back from the details.
"""
import io
import json
import struct
import zlib

import numpy as np
import pytest
import tifffile
from PIL import Image

from image_open import open_image

pytestmark = pytest.mark.full
XMP = ('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmp:Rating="4">'
       '<dc:creator><rdf:Seq><rdf:li>A &amp; B</rdf:li><rdf:li>C</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta>')
IPTC = b'\x1c\x02\x78\x00\x07stained'
FLAT = np.zeros((20, 30), np.uint8)


def said(tmp_path, name, data=None):
    p = tmp_path / name
    if data is not None:
        p.write_bytes(data)
    got = open_image(tmp_path, str(p))[0]
    return got, dict(got['info']), dict(got['more'])


def photo(kind, **save):
    b = io.BytesIO()
    Image.fromarray(np.dstack([FLAT] * 3)).save(b, kind, **save)
    return b.getvalue()


def test_imagejs_own_metadata_is_spelled_out(tmp_path):
    tifffile.imwrite(tmp_path / 'a.tif', np.zeros((2, 2, 20, 30), np.uint16), imagej=True, metadata={
        'axes': 'ZCYX', 'unit': 'um', 'spacing': 0.5, 'Info': 'Exposure = 20 ms\nScope: Acme 9\nLambda = 488 = green\na note',
        'Labels': ['one', 'two', 'three', 'four'], 'Ranges': (0.0, 10.0, 5.0, 99.5), 'Properties': {'Stain': 'Iba1'}})
    got, info, more = said(tmp_path, 'a.tif')
    assert info['Z-step'] == '0.5 µm' and got['spacing'] == 0.5
    assert (more['Info Exposure'], more['Info Scope'], more['Info Lambda'], more['Info']) == ('20 ms', 'Acme 9', '488 = green', 'a note')
    assert [more[f'Slice label {k}'] for k in (1, 2, 3, 4)] == ['one', 'two', 'three', 'four']
    assert (more['Display range 1'], more['Display range 2']) == ('0 – 10', '5 – 99.5')
    assert more['Stain'] == 'Iba1'


def test_an_ome_tiff_gives_its_scale_and_all_its_xml_says(tmp_path):
    tifffile.imwrite(tmp_path / 'a.ome.tif', np.zeros((3, 2, 20, 30), np.uint16), ome=True, metadata={
        'axes': 'ZCYX', 'PhysicalSizeX': 250.0, 'PhysicalSizeXUnit': 'nm', 'PhysicalSizeY': 0.25, 'PhysicalSizeYUnit': 'µm',
        'PhysicalSizeZ': 1.5, 'PhysicalSizeZUnit': 'µm', 'Channel': {'Name': ['DAPI', 'GFP'], 'EmissionWavelength': [461, 510]}})
    got, info, more = said(tmp_path, 'a.ome.tif')
    assert (got['um'], got['umY'], got['spacing']) == (0.25, 0.25, 1.5)
    assert (info['Pixel'], info['Z-step']) == ('0.2500 µm', '1.5 µm')
    assert (more['OME Pixels PhysicalSizeXUnit'], more['OME Channel EmissionWavelength'], more['OME Channel 2 EmissionWavelength']) == ('nm', '461', '510')
    assert not any('TiffData' in k for k in more)


def test_an_ome_tiff_names_its_microscope_lens_and_date(tmp_path):
    xml = ('<?xml version="1.0"?><OME><Instrument><Microscope Manufacturer="Acme" Model="Scope 9"/>'
           '<Objective Model="Plan" NominalMagnification="20" LensNA="0.7"/></Instrument><Image><AcquisitionDate>2026-01-02T03:04:05</AcquisitionDate>'
           '<Pixels DimensionOrder="XYCZT" SizeC="1" SizeZ="1" SizeT="1" SizeX="30" SizeY="20"/></Image><StructuredAnnotations><XMLAnnotation><Value>'
           '<OriginalMetadata><Key>Laser power</Key><Value>5 %</Value></OriginalMetadata></Value></XMLAnnotation></StructuredAnnotations></OME>')
    tifffile.imwrite(tmp_path / 'a.tif', FLAT, description=xml, metadata=None)
    _, info, more = said(tmp_path, 'a.tif')
    assert (info['Microscope'], info['Objective'], info['Date']) == ('Acme Scope 9', 'Plan, 20×, NA 0.7', '2026-01-02T03:04:05')
    assert more['OME Laser power'] == '5 %'


def test_a_tiffs_text_blocks_and_its_later_pages_are_read(tmp_path):
    mm = json.dumps({'Exposure-ms': 20, 'Camera': {'Gain': 3}})
    with tifffile.TiffWriter(tmp_path / 'a.tif') as t:
        t.write(FLAT, metadata=None, description='<MetaData><prop id="Stage" type="float" value="12.5"/></MetaData>',
                extratags=[(51123, 's', 0, mm, True), (700, 'B', len(XMP), XMP.encode(), True), (33723, 'B', len(IPTC), IPTC, True),
                           (34682, 's', 0, '[User]\nHV=5000\nSpot=3', True), (285, 's', 0, 'first', True)])
        t.write(FLAT, metadata=None, extratags=[(285, 's', 0, 'second', True)])
    _, _, more = said(tmp_path, 'a.tif')
    assert (more['Micro-Manager Exposure-ms'], more['Micro-Manager Camera Gain']) == ('20', '3')
    assert (more['ImageDescription Stage'], more['FEI metadata User HV'], more['FEI metadata User Spot']) == ('12.5', '5000', '3')
    assert (more['XMP xmp:Rating'], more['XMP dc:creator'], more['XMP dc:creator (2)']) == ('4', 'A & B', 'C')
    assert more['IPTC Caption'] == 'stained'
    assert (more['PageName'], more['Page 2 PageName'], more['Pages']) == ('first', 'second', '2')


def test_a_text_past_five_hundred_letters_is_whole(tmp_path):
    long = 'word ' * 300
    tifffile.imwrite(tmp_path / 'a.tif', FLAT, description=long, metadata=None)
    assert said(tmp_path, 'a.tif')[2]['ImageDescription'] == long.strip()


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


def test_a_pngs_compressed_text_and_colour_chunks_are_read(tmp_path):
    png = photo('PNG')
    extra = (chunk(b'zTXt', b'Notes\0\0' + zlib.compress(b'packed')) + chunk(b'iTXt', 'Título\0'.encode('latin1') + b'\1\0es\0\0' + zlib.compress('señal'.encode()))
             + chunk(b'cHRM', struct.pack('>8I', 31270, 32900, 64000, 33000, 30000, 60000, 15000, 6000)) + chunk(b'oFFs', struct.pack('>iiB', 7, -3, 1))
             + chunk(b'sCAL', b'\x010.25\x000.5') + chunk(b'tEXt', b'Comment\0one') + chunk(b'tEXt', b'Comment\0two') + chunk(b'prVt', b'\1\2')
             + chunk(b'zTXt', b'Torn\0\0nothing'))
    _, _, more = said(tmp_path, 'a.png', png[:33] + extra + png[33:])
    assert (more['Notes'], more['Título']) == ('packed', 'señal')
    assert more['White point'] == '0.3127, 0.329' and more['Offset'] == '7, -3 µm' and more['Pixel scale'] == '0.25 × 0.5 m'
    assert (more['Comment'], more['Comment (2)']) == ('one', 'two')
    assert more['Chunk prVt'] == 'base64…' and more['Torn'] == 'base64…'


def segment(n, body):
    return bytes([0xff, n]) + struct.pack('>H', len(body) + 2) + body


def test_a_jpegs_captions_and_every_other_segment_are_read(tmp_path):
    jpg = photo('JPEG')
    iptc = b'Photoshop 3.0\0' + b'8BIM\x04\x04\0\0' + struct.pack('>I', len(IPTC)) + IPTC
    extra = segment(0xed, iptc) + segment(0xee, b'Adobe\0\x64\0\0\0\0\1') + segment(0xe7, b'ACME\0\1\2') + segment(0xfe, b'one') + segment(0xfe, b'two')
    _, _, more = said(tmp_path, 'a.jpg', jpg[:2] + extra + jpg[2:])
    assert more['IPTC Caption'] == 'stained' and more['Adobe transform'] == 'YCbCr'
    assert more['APP7 ACME'] == 'base64…' and (more['Comment'], more['Comment (2)']) == ('one', 'two')


def test_a_webp_gives_its_camera_and_its_blocks(tmp_path):
    e = Image.Exif(); e[0x010f], e[0x0110] = 'Acme', 'Phone 9'
    got, info, more = said(tmp_path, 'a.webp', photo('WEBP', exif=e.tobytes(), xmp=XMP.encode(), lossless=True))
    assert [k for k, _ in got['info']] == ['Field', 'Depth', 'Camera'] and info['Camera'] == 'Acme Phone 9'
    assert more['Coding'] == 'lossless' and more['XMP xmp:Rating'] == '4'


def test_a_bmp_gives_its_header(tmp_path):
    _, _, more = said(tmp_path, 'a.bmp', photo('BMP', dpi=(254, 254)))
    assert (more['Bits per pixel'], more['Compression'], more['Pixel density']) == ('24', 'none', '10000 × 10000 px/m')


def test_a_heics_xmp_and_coding_are_read(tmp_path):
    import pillow_heif
    p = tmp_path / 'a.heic'
    pillow_heif.from_pillow(Image.fromarray(np.dstack([FLAT] * 3))).save(p, xmp=XMP.encode(), quality=-1)
    _, _, more = said(tmp_path, 'a.heic')
    assert more['XMP xmp:Rating'] == '4' and more['Coding'].startswith('HEVC')


def test_imagejs_header_repeated_on_each_slice_is_listed_once(tmp_path):
    head = 'ImageJ=1.54f\nimages=2\nslices=2\nmin=0.0\n'
    with tifffile.TiffWriter(tmp_path / 'a.tif') as t:
        for _ in range(2):
            t.write(FLAT, metadata=None, description=head)
    _, _, more = said(tmp_path, 'a.tif')
    assert more['ImageJ slices'] == '2' and more['Pages'] == '2' and not [k for k in more if k.startswith('Page 2')]
