# Verify: speaker notes (about 14 min 40 s, leaving a little slack for the 15-minute slot)

Times are targets for each slide. Divider slides (3, 5, 9) get one transition sentence.

---

**Slide 1: Title (0:15)**
Hi everyone, we're the Verify team. Verify is a code reviewer built for a problem that is growing fast: catching the bugs that AI-written code hides.

**Slide 2: Agenda (0:10)**
We'll start with the situation, then our solution, then a live demo and how it compares to what's out there.

**Slide 3: Introduction (0:05)**
First, who we are.

**Slide 4: Meet the team (0:15)**
We're a team of six: Deethya, Joselyn, Josh, Gabriela, Humphrey and Elizabeth. Between us we covered the frontend, the backend, the analysis and the testing.

**Slide 5: Situation overview (0:05)**
Now the problem.

**Slide 6: The problem (1:00)**
Three things are going wrong. The first is speed: AI tools write code faster than anyone can review it, so problems slip through unread. The second is silent bugs: the code runs, but it doesn't hold together. Think missing imports, swallowed errors, or a function called with the wrong arguments. The third is a fixed rulebook: linters only check their own rules, not your team's or your company's standards. So fast code meets a review process that hasn't kept up.

**Slide 7: Who experiences it (0:40)**
Three groups feel this. Developers using AI need to catch code that looks fine but breaks once it runs. Teams and companies need code checked against their own guidelines and industry rules. And students need their work checked against course requirements, with a plain-language fix for each problem.

**Slide 8: How AI bugs slip through (1:20)**
This isn't just a feeling. Veracode's 2025 report tested AI-generated code on 80 curated tasks across more than 100 models. Across all tasks, 45% of the code failed security tests. For Java it was 70%, and for cross-site scripting and log injection it was 86% and 88%. The table shows why these get through. Insecure code works in testing, but the input is never cleaned. A fake package has a name that sounds real, so attackers can register it. A wrong call has no syntax error, so fast linters skip it, but it crashes at runtime. We hit that last one ourselves in our Calculator test project.

**Slide 9: Our solution (0:05)**
So here's what we built.

**Slide 10: Overview (1:10)**
Verify is a hybrid. Deterministic analysis handles the parts that have a right answer. A language model handles the parts that need judgement. Then deterministic code checks and labels the model's output before anyone sees it. Why not just use the model alone? A model reads code as text. It's good at intent and weak at counting: line numbers, nesting depth, how many branches a function has. So we give it exact facts. Three inputs shape every review: static analysis, existing code standards, and the user's own context.

**Slide 11: Tree-sitter (1:10)**
The first input is tree-sitter, a parser that builds a syntax tree for each file. It's error-tolerant, so a file with a mistake still gets analysed. We use it for Python, JavaScript, TypeScript, Java and C++, and sqlglot for SQL. From each file we extract functions and classes, complexity, nesting depth, imports and exports, and a fingerprint of each function body. The fingerprint lets us spot duplicated code across files. The model gets these as measurements and judges what they mean.

**Slide 12: Security standards (1:10)**
The second input is published security standards: the OWASP Top 10 for 2025, a curated list of 38 CWE weaknesses, and SEI CERT rules for Java and C++, since CERT has nothing for the other languages. We learned something here. We first asked the model to label its own findings, and in testing it often skipped the label or got it wrong. So now the code assigns the label from a fixed table, and a label is only shown if it's a real identifier. The trade-off is that a finding may go unlabelled, but it's never mislabelled with something made up.

**Slide 13: How Verify works (0:50)**
Six steps: facts first, AI second, cleanup last. You paste a snippet or upload up to 10 files. Tree-sitter reads the structure. We map which files import which. The AI reviews each file along with its related files. Then we check across the whole project for circular imports, missing imports and duplicated code. Finally we drop bad findings, merge duplicates and limit noise, and you get suggested fixes.

**Slide 14: Tech stack (0:30)**
The frontend is React with TypeScript, Vite and Tailwind. The backend is FastAPI in Python. Parsing is tree-sitter, and the model is reached through OpenRouter. Supabase gives us the database and sign-in, with row-level security on every table, so users only see their own data. We test with Jest and pytest, run through GitHub Actions.

**Slide 15: Overall pipeline (0:30)**
Here's the whole loop. The browser sends code to the API server, static analysis parses it, the LLM reviews it, we validate and clean the result, store it, and return it to the browser. The user's documents feed into the LLM step.

**Slide 16: LLM pipeline (0:50)**
Here's the model step in detail. Each file's review gets four inputs: the rules, the code with its tree-sitter summary, related files from the import graph, and the user's context. Then we repair and validate the model's answer, clean and merge it, and return the review. A project gets two model calls: one per file, then a second project-level call that looks across files using the first round's summaries. If the model is rate-limited or fails, the user still gets the static findings and a clear message.

**Slide 17: Demo (3:00)**
*Presenter tip: do a dry run just before presenting, since the free model has a daily request limit and its answers vary. Keep screenshots of a good run as a backup.*
1. Paste or upload `standards_demo.py`. Point out the security findings and their OWASP and CWE tags (about 1 minute).
2. Open the Documentation tab, upload `team_standards.md`, run the same file again with the document selected. Show the findings that say "Per team_standards.md" (about 1 minute).
3. Upload a small multi-file project. Show the import graph and a project-level finding (about 45 seconds).
4. Open one finding and read its plain-language fix.

**Slide 18: How Verify compares (0:40)**
Linters are fast but only check their own config rules. AI chat understands intent, but only for what you paste in. Human review sees everything but takes hours or days. Verify aims for linter speed with a reviewer's understanding: it understands intent, sees how files connect, uses your standards, and gives a plain-language fix.

**Slide 19: Future scope (0:40)**
Four next steps. First, rule-based checks for every language, because today only SQL has checks that run without the model. Second, a better model: we're on a free model with daily limits, and a paid one would likely perform better and remove those caps. Third, richer standards, such as MISRA for C++ or PEP 8 for Python, with tags linking to the official pages. Fourth, a privacy option, because code is sent to a hosted model, so a self-hosted option would suit people who can't share theirs.

**Slide 20: Thank you (0:30)**
To close: Verify uses a parser for the facts, a model for the judgement, and code to check the result. Users can bring their own standards, and the tool is open about its limits. It's a review assistant, not a replacement for a security scanner or a human reviewer. Thank you, and we're happy to take questions.

**Slide 21: References**
Leave this up during questions. No speaking needed.
