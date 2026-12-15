// The page's check of a run's output (web/models/hints.js) on the cases test_hints.py hands it as JSON, each
// {output, ids}: what it finds wrong, and what the log keeps of the output.
import { problems, checked } from "../web/models/hints.js";

const cases = JSON.parse(process.argv[2]);
console.warn = () => {};
console.log(JSON.stringify(cases.map(({ output, ids }) => ({ problems: problems(output, ids), kept: checked(output, () => ids) }))));
