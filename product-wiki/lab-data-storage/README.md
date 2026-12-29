# Where labs keep their images, and what a browser can reach

Where research labs, microscopy labs in particular, keep raw images and analysis files, and which
of those places a static web page with no server of its own can read and write. The page covers
the technology, not the biology. RaunTruth reads a study's images and files from Google Drive today.

Researched 2026-12-29 by a research subagent that opened each source cited below; claims marked
"snippet only" come from search results whose page was not opened.

## Key insights

- No survey says where microscopy labs keep images; the best numbers are general research-data surveys.
- In a 999-person University of California survey, lab computers and lab drives held about 40% of research data.
- Lab and campus cloud drives held about 22%, the largest single share in that survey.
- Microsoft hosts about twice as many US university mailboxes as Google.
- Storage caps since 2022 pushed several universities from Google Drive and Box to OneDrive.
- A static page can reach a local or mounted drive, OneDrive and Dropbox; Box needs a server for sign-in.
- OMERO is microscopy's leading data platform, but each server's admin must open it to other sites.

## Where labs keep their data

There is no microscopy- or neuroscience-specific count of storage locations. The figures below are
from wider research-data surveys, so they stand in for microscopy labs rather than describe them.

**University of California, system-wide research data backup survey** [1]. 999 respondents (57%
researchers, 9.5% lab managers, 2.8% core facilities), mostly UCLA, Berkeley, Santa Cruz and Irvine.
Posted 10 December 2021; the document gives no survey date. Mean share of a unit's research data in
each place (N = 793):

| Place | Mean share |
|---|---|
| Enterprise cloud shared drives (Box, OneDrive, Google Drive) | 22.1% |
| Desktops and laptops | 20.7% |
| Lab-controlled network drives (NAS) | 11.2% |
| USB and external drives | 10.2% |
| Unit-controlled network drives | 8.7% |
| Computing clusters | 7.6% |
| Personal devices or personal cloud accounts | 6.9% |
| Enterprise network drives | 5.0% |
| Institutional cloud accounts (AWS, Azure, GCP) | 3.9% |

Cloud services used for backup, counted as selections in a multi-select question (1,137 in all):
Google Drive 371, Box 231, Dropbox 207, AWS 73, OneDrive/Office 365 71. Comments mention Box and
Google Drive contracts and quota caps forcing labs to rethink storage. There is no breakdown for
imaging.

**NFDI4BIOIMAGE community survey, 2021** [2]. 203 bioimaging respondents, two thirds in Germany,
collected June to July 2021. It asks no storage-location question. People analyse their own images
"mostly on local computers"; data sent to outside analysts goes mostly through institutional cloud
storage. 48 of 200 use OMERO, 25 are preparing to and 46 are interested; every other data platform
had fewer than 36 users. A 2026 follow-up survey closed on 30 April 2026, with no published results
found (snippet only) [3].

**Ithaka S+R US Faculty Survey 2018** [4]. 10,919 US faculty. The "vast majority" keep research data
on their own computers and "roughly half" use a cloud storage service; 44% of scientists use one
often.

**Digital Research Alliance of Canada, 2023** [5]. 511 researchers; 83.2% use cloud technologies,
mainly for storage (84% in health research). Over half have concerns about commercial cloud.

**Core facilities**, as examples rather than counts: Karolinska Institutet's imaging core offers a
lab network drive and an OMERO server; Charles University's core keeps data on its own network drive
for 90 days and leaves long-term storage to the user (both snippet only) [6].

## Which cloud suite a university provides

- By mail records of about 4,200 `.edu` domains in November 2024: Microsoft 41.6%, Google 21.7%,
  other (mostly self-hosted) 21.8% [7]. A 2017 analysis gave Office 365 40.8% and Google 18.3% [8].
  Mail hosting is a proxy for the suite a campus licenses, not for where files go.
- Google Workspace for Education ended unlimited storage in July 2022, with 100 TB pooled per
  institution [9]. UC Irvine was about 5 PB over that limit and cut new accounts to 20 GB [10]; CU
  Boulder caps Google Drive at 5 GB and points users to OneDrive, up to 5 TB [11].
- Microsoft 365 Education also moved to pooled storage, 100 TB per tenant, from renewals after
  1 August 2024 [12].
- Penn State retired Box for OneDrive and SharePoint by June 2021, citing cost and Box ending
  unlimited storage [13]. Similar moves at Indiana, Northwestern, UMass and Nebraska Omaha were seen
  in snippets only.
- Dropbox ended unlimited storage on its Advanced plan in August 2023 [14]. No source on Dropbox
  licences at universities was found.
- In Germany, sciebo, a Nextcloud service run by the University of Münster, has over 220,000 users
  at 43 institutions [15].

## What a page with no server can reach

| Storage | Read and write from the browser | What it takes |
|---|---|---|
| Local or mounted disk | Read and write in Chrome and Edge; read-only folder import in Firefox and Safari | File System Access API [16][17]; reaches a network drive the computer has mounted |
| OneDrive, SharePoint | Yes | MSAL.js sign-in with PKCE; files fetched by their pre-signed download link; Microsoft's File Picker [18][19][20] |
| Dropbox | Yes | Sign-in with PKCE and short-lived tokens; the Chooser component [21][22] |
| Box | Not without a server | CORS is set per app, but the token exchange needs a client secret and PKCE is not offered [23][24][25] |
| OMERO | Only where the server's admin allows it | CORS is off by default; login needs a CSRF token and a same-site referer; the JSON API writes no images [26][27] |
| Zenodo, BioImage Archive | Read only | Their APIs answer any origin; public data only [28] |
| S3-compatible storage | Possible, awkward | The bucket owner sets CORS and hands out signed links [29] |
| Nextcloud (sciebo and others) | Not without server changes | CORS is off by default (third-party write-up) [30] |

- **OneDrive's real hurdle is each university's consent policy.** Microsoft's default policy for new
  tenants blocks users from approving the broad scopes `Files.Read.All`, `Files.ReadWrite.All` and
  the `Sites.*` scopes; plain `Files.Read` and `Files.ReadWrite` are not blocked [31]. A browser
  session renews every 24 hours [18].
- **SMB and NFS network drives** cannot be reached from a browser directly; once the computer mounts
  one, the local-disk route reaches it (reasoning, not a cited document).
- Live checks on 2026-12-29: `graph.microsoft.com` and Zenodo's API answered `Access-Control-Allow-Origin: *`;
  Dropbox's content endpoint echoed the test origin.

## OMERO's spread

No official count exists. The OME project says OMERO is used in "hundreds of institutions
world-wide" [32]; the University of Arizona's imaging core estimates "over 1,000 OMERO servers in
use worldwide", without saying how [33]. The best survey figure is 48 of 200 bioimaging respondents
[2].

## Sources

All accessed 2026-12-29.

- [1] University of California research data backup survey (PDF),
  https://lists.ucr.edu/pipermail/ritl/attachments/20211210/4e3f2948/attachment-0001.pdf
- [2] Schmidt et al., NFDI4BIOIMAGE community survey, F1000Research 2022,
  https://pmc.ncbi.nlm.nih.gov/articles/PMC9641114/
- [3] FocalPlane, the NFDI4BIOIMAGE 2026 survey (snippet only),
  https://focalplane.biologists.com/2026/04/02/the-nfdi4bioimage-research-data-management-community-survey-2026/
- [4] Ithaka S+R US Faculty Survey 2018,
  https://sr.ithaka.org/wp-content/uploads/2019/03/SR-Report-US-Faculty-Survey-2018-04122019.pdf
- [5] Digital Research Alliance of Canada, Researcher Council cloud survey report (2023),
  https://zenodo.org/records/7909085/files/Alliance%20Researcher%20Council%20Cloud%20Survey%20Report_ENGLISH_Final.pdf
- [6] Karolinska Institutet, data management using OMERO, https://ki.se/en/research/data-management-using-omero ;
  Charles University imaging facility storage guidelines, https://web.natur.cuni.cz/sekce-bi/VMCF/storage-guidelines/ (both snippet only)
- [7] Spam Resource, ranking mailbox providers (November 2024),
  https://www.spamresource.com/2024/11/fun-with-data-ranking-mailbox-providers.html
- [8] Inside Higher Ed (25 May 2017), https://www.insidehighered.com/index%2Ephp/node/13577
- [9] Google Workspace for Education storage overview,
  https://knowledge.workspace.google.com/admin/getting-started/editions/overview-of-google-workspace-for-education-storage?hl=en
- [10] UC Irvine OIT, Google storage tiers (6 April 2023), https://www.oit.uci.edu/2023/04/06/introducing-google-storage-tiers
- [11] CU Boulder OIT, Google storage limitations,
  https://oit.colorado.edu/services/messaging-collaboration/google-workspace/google-storage-limitations
- [12] Microsoft Learn, pooled storage management for Microsoft 365 Education,
  https://learn.microsoft.com/microsoft-365/education/deploy/pooled-storage-management
- [13] Penn State, retiring Box (17 August 2020),
  https://www.psu.edu/news/information-technology/story/penn-state-retire-box-service-2021
- [14] TechCrunch, Dropbox drops unlimited storage (25 August 2023),
  https://techcrunch.com/2023/08/25/dropbox-drops-unlimited-storage-blames-crypto-miners-and-resellers-for-the-change
- [15] sciebo, about, https://docs.sciebo.de/en/about/
- [16] MDN, `showDirectoryPicker()`, https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker
- [17] MDN browser-compat-data (File System Access API, `webkitdirectory`), https://github.com/mdn/browser-compat-data
- [18] Microsoft identity platform, authorization code flow,
  https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow
- [19] Microsoft Graph, download a file's contents, https://learn.microsoft.com/en-us/graph/api/driveitem-get-content
- [20] OneDrive file pickers, https://learn.microsoft.com/en-us/onedrive/developer/controls/file-pickers/
- [21] Dropbox OAuth guide, https://docs.dropboxapi.com/dropbox-api/docs/oauth
- [22] Dropbox Chooser, https://docs.dropboxapi.com/dropbox-api/docs/pre-built-components/chooser
- [23] Box developer docs, CORS, https://developer.box.com/guides/security/cors/
- [24] Box API reference, request access token, https://developer.box.com/reference/post-oauth2-token
- [25] Box Pulse feature request, add PKCE support (9 October 2025),
  https://pulse.box.com/forums/909778-help-shape-the-future-of-box/suggestions/50572956-add-pkce-support-for-oauth2-applications
- [26] OMERO JSON API, https://omero.readthedocs.io/en/stable/developers/json-api.html
- [27] OMERO configuration properties, https://omero.readthedocs.io/en/stable/sysadmins/config.html
- [28] Zenodo developers, https://developers.zenodo.org/ ; BioImage Archive downloads,
  https://www.ebi.ac.uk/bioimage-archive/help-download (snippet only)
- [29] Amazon S3, CORS, https://docs.aws.amazon.com/AmazonS3/latest/userguide/cors.html
- [30] Enabling CORS on Nextcloud (third-party),
  https://amosproj.github.io/amos2021ws03-teams-to-nextcloud/Documentation/EnablingCORSonNextcloud.html
- [31] Microsoft Entra, app consent policies,
  https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/manage-app-consent-policies and
  https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/configure-user-consent
- [32] OME, OMERO for institutions, https://www.openmicroscopy.org/omero/institution/
- [33] University of Arizona imaging cores, OMERO, https://microscopy.arizona.edu/omero

## Growth log

- **2026-12-29** — page created from a research pass on where labs keep data and what a static page
  can reach, asked for by the owner; sources opened by a research subagent, live CORS checks made.

## Open questions

- Where do microscopy and neuroscience labs specifically keep images? The NFDI4BIOIMAGE 2021
  supplement and its 2026 survey results may say; image.sc forum threads were not mined.
- Do the labs RaunTruth works with match these general surveys? Nothing here comes from them.
- Can an OMERO.web session be opened from another site at all, and which endpoints serve pixels?
- Does Box offer PKCE or any secret-free sign-in for browser apps?
- How many universities license Box or Dropbox, and how many store files in Microsoft 365 rather
  than Google?

## Gaps / not verified

- The UC survey's date is inferred from when it was posted.
- The Northwestern Box page returned 404 and the Cao 2025 *Journal of Microscopy* paper returned
  403; neither was read.
- Several university moves (Indiana, Northwestern, UMass, Nebraska Omaha, WashU, Imperial) were seen
  in search snippets only and are not cited as facts above.
