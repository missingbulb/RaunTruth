// Checks req/shell/status-bar/log: the log's button, first in the status bar, opens the log's Timeline on both pages; its
// pill counts the messages said since it appeared, a new one keeping it on, and goes a few seconds after the last,
// starting over at the next; and it is red while an error is among them.
// How it works: a red message is had by giving the page's address an image the study has not; the page's clock is moved
// past the pill's time.
//   node web-tests/log_button_driver.mjs
import { testWorld, mustHold, idle, look, act, timePasses } from "./world.mjs";
import { movesOn } from "../web/shell/log_pill.js";

const w = await testWorld();
const pill = (page) => look(page, () => { const p = $("#sb-log .pill"); return p.classList.contains("on") ? p.textContent : null; });
const red = (page) => look(page, () => $("#sb-log .pill").classList.contains("err"));
const saves = async (page) => {
  await page.click("#user-menu summary");
  await page.click("#open-settings");
  await page.click("#settings-save");
  await idle(page);
};

await mustHold(movesOn("Downloading Python… 3.5 of 12 MB", "Downloading Python… 11 of 12 MB"), "a download further on is no new message");
await mustHold(!movesOn("Downloading Python…", "Starting Python…"), "the next piece of work is");
await mustHold(!movesOn("Saved image-1.csv.", "Saved image-2.csv."), "and so is a second file whose name differs by its number");

try {
  for (const setup of [false, true]) {
    const on = setup ? "Study Setup" : "the Study page";
    const device = w.device().dated(), page = await (setup ? device.opensSetup("teststudy") : device.opens("teststudy"));
    await idle(page);
    const first = await look(page, () => {
      const bar = $("#statusbar"), at = $("#sb-log").getBoundingClientRect();
      return bar.firstElementChild.id === "sb-log" && at.width > 0 && at.right <= $("#status").getBoundingClientRect().left
        && getComputedStyle($("#sb-log")).borderLeftWidth === "0px" && getComputedStyle($("#sb-now")).borderLeftWidth === "0px";
    });
    await mustHold(first, `on ${on} the log's button stands before the message, no line between them`);
    await timePasses(page, 5000);
    await mustHold(await pill(page) === null, `on ${on} the pill is gone a few seconds after the last message`, await pill(page));

    if (!setup) {
      await page.keyboard.press("Escape");
      await page.click("#theme");
      await mustHold(await pill(page) === null, "a click, which the log records, shows no pill", await pill(page));
      await saves(page);
      await mustHold(await pill(page) === "1", "a message shows the pill, counting it", await pill(page));
      await timePasses(page, 2500);
      await saves(page);
      await mustHold(await pill(page) === "2", "a second while it shows is counted with it", await pill(page));
      await timePasses(page, 2500);
      await mustHold(await pill(page) === "2", "and keeps it on for as long again", await pill(page));
      await timePasses(page, 2500);
      await mustHold(await pill(page) === null, "then it goes", await pill(page));
      await saves(page);
      await mustHold(await pill(page) === "1", "the next message starts it over", await pill(page));
      await mustHold(!await red(page), "with no error among them the pill is grey");
      await act(page, () => { location.hash = "#0000000"; });
      await page.waitForFunction(() => $("#status").classList.contains("err"));
      await mustHold(await pill(page) === "2" && await red(page), "an error among the messages turns it red", await pill(page));
      await saves(page);
      await mustHold(await pill(page) === "3" && await red(page), "and it stays red while that error is counted", await pill(page));
      await timePasses(page, 5000);
      await saves(page);
      await mustHold(await pill(page) === "1" && !await red(page), "the next count starts grey", await pill(page));
    }

    await page.click("#sb-log");
    await page.waitForFunction(() => $("#log-dlg").open);
    const shown = await look(page, () => [...document.querySelectorAll("#log-dlg [role=tabpanel]")].filter((p) => !p.hidden).map((p) => p.dataset.tab).join());
    await mustHold(shown === "timeline", `on ${on} the button opens the log on its Timeline`, shown);
    await device.close();
  }
} finally {
  await w.end();
}
