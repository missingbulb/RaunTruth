## 2027-01-01 · born · no study's code runs in the site's page (#1879)
- **Source:** the plan for #1879, whose last step takes the old mounting of a study's page module
  out.
- **Reason:** the sandbox protects the sign-in only while it is the one place a study's code runs;
  one import or link of a study's file, for one study or one release, undoes it with nothing seen on
  the page.
- **Actor:** @missingbulb (owner), in #1879's decisions.
- **Mechanism:** a declared world check over web/ past the sandbox's inside. A study's file reaches
  the page under a computed address, so an import, a stylesheet or a worker named only as the page
  runs is found, whatever it names.
- **Rejected:** looking for the word studies/ in the address: the page built it far from the import.
- **Retire when:** the page's own content policy refuses a script or stylesheet from under studies/.
