# grade-path

**The fastest way to the grade you want.** grade-path reads your Canvas course, ranks every unfinished item by *grade points per hour*, and lists the shortest set of items that gets you to a target grade.

[![test](https://github.com/SethR0ice/grade-path/actions/workflows/test.yml/badge.svg)](https://github.com/SethR0ice/grade-path/actions/workflows/test.yml)
![zero runtime dependencies](https://img.shields.io/badge/runtime%20deps-0-brightgreen)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![license](https://img.shields.io/badge/license-MIT-blue)

Canvas tells you your grade. It doesn't tell you which assignment to do next. grade-path does.

```
$ grade-path 123456 --target 80

  Now (if nothing else gets done)  ██████░░░░░░░░░░░░░░░░░░ 23.1%
  After ungraded work is graded   ███████░░░░░░░░░░░░░░░░░ 28.1%
  Ceiling (everything done)       ████████████████████████ 98.9%

  Best points per hour
  +  25 pts   90 min   16.7/hr  Final Project
  + 6.7 pts   25 min     16/hr  Quiz 2
  + 6.7 pts   25 min     16/hr  Quiz 3
  +   3 pts   18 min     10/hr  Unit 2 Reading Activities    (40% done)
  +   5 pts   30 min     10/hr  Unit 3 Reading Activities
  ...

  Path to 80%: 7 items, about 4.4 h
   1. Final Project                                   90 min → 53.1%
   2. Quiz 2                                          25 min → 59.8%
   3. Quiz 3                                          25 min → 66.5%
   4. Unit 2 Reading Activities                       18 min → 69.5%
   5. Unit 3 Reading Activities                       30 min → 74.5%
   6. Unit 4 Reading Activities                       30 min → 79.5%
   7. Unit 2 Challenge Set                            45 min → 86.2%
```

Try it right now on sample data, with no account or token needed:

```
npx github:SethR0ice/grade-path --demo --target 80
```

## What it gets right that a spreadsheet doesn't

- **Weighted categories.** A 10-point quiz in a 20% group can be worth more than a 50-point lab in a 10% group. Every item is converted into real percentage points of your final grade.
- **Partly finished work.** Tools like zyBooks, Pearson and McGraw Hill sync partial scores into Canvas. grade-path treats a 40%-done item as 60% left, both in points *and* in time.
- **Ungraded submissions.** Canvas shows 0 on work you turned in but the teacher hasn't graded. grade-path counts those separately, so they don't show up as to-dos.
- **Zero-weight and excluded groups** (extra credit, practice) are left out of the math, as Canvas does.
- **Unweighted courses** fall back to raw points automatically.

## Install

```
npm install -g github:SethR0ice/grade-path
```

Get a token: in Canvas, open **Account → Settings → + New Access Token**. Then:

```
export CANVAS_URL=https://yourschool.instructure.com
export CANVAS_TOKEN=...            # stays on your machine; grade-path only reads

grade-path                         # list your courses and their ids
grade-path 123456 --target 80      # plan for one course
grade-path 123456 --json           # machine-readable output
```

## Use it from an AI assistant (MCP)

grade-path ships an [MCP](https://modelcontextprotocol.io) server, so Claude or any other MCP client can answer *"what should I do tonight to get a B?"* from your real grades.

Claude Code:

```
claude mcp add grade-path -e CANVAS_URL=https://yourschool.instructure.com -e CANVAS_TOKEN=... -- npx -y -p grade-path grade-path-mcp
```

Tools: `list_courses`, `grade_plan { course_id, target? }`.

## Use it as a library

```js
const { plan } = require('grade-path');
const groups = /* GET /api/v1/courses/:id/assignment_groups?include[]=assignments&include[]=submission */;
const p = plan(groups, { target: 80, minutes: title => /essay/i.test(title) ? 120 : 30 });
```

`plan()` is pure (no network calls), so you can feed it data from any source. It ships with TypeScript types (`AssignmentGroup`, `Plan`, `RankedItem`).

## How it works

1. Each category contributes `weight × earned / possible`. That gives your grade if nothing else is turned in.
2. Each unfinished item gains `100 × weight × points_left / category_points / total_weight` percentage points.
3. Time is estimated from the item's title (participation and reading about 30 min, quizzes 25, challenges 45, finals 90) and scaled by how much is left. Pass your own `minutes` function to override.
4. Items are sorted by points per hour. The path to your target adds items in that order until the target is reached. Each item is small compared to the gap, so this greedy order comes close to the best possible plan.

## Privacy

grade-path is read-only. It never submits, posts or messages anything. Your token is read from an environment variable and sent only to your own Canvas server.

## License

MIT © Seth Rice ([R0ice](https://twitch.tv/r0ice))
