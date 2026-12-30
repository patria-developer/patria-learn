/**
 * The sample course "Intro to Git". Every command and output in it was run for real with Git 2.54.
 * Change one, and run the lessons from the start again.
 */

/** `code`, **bold**, *italic*, [words](address), and a new line. */
const marks = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\)|\n)/;

const inline = (source: string) =>
  source
    .split(marks)
    .filter(Boolean)
    .map((part) => {
      const marked = (text: string, type: string, attrs?: { href: string }) => ({ type: "text", text, marks: [{ type, attrs }] });
      if (part === "\n") return { type: "hardBreak" };
      if (!marks.test(part)) return { type: "text", text: part };
      if (part.startsWith("`")) return marked(part.slice(1, -1), "code");
      if (part.startsWith("**")) return marked(part.slice(2, -2), "bold");
      if (part.startsWith("*")) return marked(part.slice(1, -1), "italic");
      const [, text = "", href = ""] = /^\[(.+)\]\((.+)\)$/.exec(part) ?? [];
      return marked(text, "link", { href });
    });

const p = (source: string) => ({ type: "paragraph", content: inline(source) });
const callout = (source: string) => ({ type: "callout", content: inline(source) });
const heading = (level: 2 | 3, source: string) => ({ type: "heading", attrs: { level }, content: inline(source) });
const code = (...lines: string[]) => ({ type: "codeBlock", content: [{ type: "text", text: lines.join("\n") }] });
const items = (list: string[]) => list.map((item) => ({ type: "listItem", content: [p(item)] }));
const bullets = (...list: string[]) => ({ type: "bulletList", content: items(list) });
const steps = (...list: string[]) => ({ type: "orderedList", attrs: { start: 1 }, content: items(list) });
const lesson = (title: string, ...content: object[]) => ({ title, body: { type: "doc", content } });

export const introToGit = {
  title: "Intro to Git",
  description: "Save your work, undo mistakes and work with other people on GitHub.",
  level: "Beginner" as const,
  topic: "Backend",
  author: "Patria Developer",
  cover: "indigo",
  outcomes: ["Save your work in small steps", "Undo a mistake without losing the rest", "Try something out on a branch", "Ask others to look at your work with a pull request"],
  prerequisites: "A computer you can install a program on. You don't need to know how to program.",
  chapters: [
    {
      title: "Getting started",
      lessons: [
        lesson(
          "What Git is",
          p("Git keeps a history of your project. Each time you save a point in that history, you can come back to it later. You can compare it with today, or share it."),
          p("Think of the files you may know: `poster-final`, `poster-final-2`, `poster-really-final`. With Git, you keep *one* file, and Git remembers the older versions."),
          p("Git runs on your computer. [GitHub](https://github.com/) is a website that stores a copy, so other people can see it and help."),
          callout("You don't need GitHub to use Git. It's one place to work with other people."),
          heading(2, "Set up Git"),
          p("You type Git commands into a terminal, a window that takes text instead of clicks."),
          steps(
            "Download Git from [git-scm.com](https://git-scm.com/) and install it.",
            "Open a terminal. On Windows, open **Git Bash**, which comes with Git. On a Mac, open **Terminal**.",
            "Type the command below and press Enter.",
          ),
          code("git --version"),
          p("You see a version number, such as this. Yours may be different."),
          code("git version 2.54.0.windows.1"),
          heading(2, "Tell Git who you are"),
          p("Git writes your name and email on everything you save. Use your own in place of these."),
          code('git config --global user.name "Sam Rivera"', 'git config --global user.email "sam@example.com"'),
          p("Nothing appears. In a terminal, that usually means it worked."),
          callout("Without a name and email, Git usually refuses to save your first version.\nPeople who get a copy of your project can see both."),
        ),
        lesson(
          "Your first commit",
          p("A **commit** is a saved snapshot of your project. You choose what goes in it, and you add a short message about it."),
          p("Make a folder called `portfolio`, move into it, and tell Git to watch it."),
          code("mkdir portfolio", "cd portfolio", "git init -b main"),
          p("Git answers with a line like this. It says where your folder is: the part before `/.git/`. Yours is in another place, and you need it in a moment."),
          code("Initialized empty Git repository in C:/Users/sam/portfolio/.git/"),
          p("A folder that Git watches is called a **repository**. `main` is the name of its main line of work."),
          p("Now open a plain text editor, such as Notepad. Type this line, press Enter, and save the file as `about.txt` in the `portfolio` folder, at the place Git named above."),
          code("I design posters and apps."),
          callout("TextEdit on a Mac saves formatted text at first. Choose Format, then Make Plain Text, before you save."),
          p("Ask Git what it sees."),
          code("git status"),
          code(
            "On branch main",
            "",
            "No commits yet",
            "",
            "Untracked files:",
            '  (use "git add <file>..." to include in what will be committed)',
            "\tabout.txt",
            "",
            'nothing added to commit but untracked files present (use "git add" to track)',
          ),
          p("*Untracked* means Git sees the file but doesn't save it yet. First choose the file, then save it with a message."),
          code("git add about.txt", 'git commit -m "Add about page"'),
          code("[main (root-commit) 1ae1f60] Add about page", " 1 file changed, 1 insertion(+)", " create mode 100644 about.txt"),
          p("`1ae1f60` is the ID of your commit. Yours is different, and so is every ID in this course."),
          callout('Keep the `-m "..."` part. Without it, Git opens a text editor, often one inside the terminal. If that happens, type `:q!` and press Enter, then try again.'),
        ),
        lesson(
          "Undo a mistake",
          p("Your commit is a safe point. Now break something on purpose."),
          p("Open `about.txt`, change the line to `I design postrs.` and save. Then ask Git what changed."),
          code("git diff"),
          code(
            "diff --git a/about.txt b/about.txt",
            "index c971256..3fcccd8 100644",
            "--- a/about.txt",
            "+++ b/about.txt",
            "@@ -1 +1 @@",
            "-I design posters and apps.",
            "+I design postrs.",
          ),
          p("The line with `-` is the old one. The line with `+` is the new one."),
          heading(2, "Before you commit"),
          p("To throw the change away, restore the file."),
          code("git restore about.txt"),
          p("Nothing appears. Open the file again, and your old line is back."),
          callout("`git restore` deletes your changes for good. Git never saved them, so it can't bring them back."),
          heading(2, "After you commit"),
          p("Change the line to `I design everything for everyone.` and save. Then commit it."),
          code("git add about.txt", 'git commit -m "Change intro"'),
          p("You change your mind. `HEAD` means your latest commit, and **revert** makes a new commit that does the opposite."),
          code("git revert HEAD --no-edit"),
          code('[main f9bfb04] Revert "Change intro"', " Date: Wed Dec 23 18:07:49 2026 +0700", " 1 file changed, 1 insertion(+), 1 deletion(-)"),
          p("The file has your old line again. See the whole history:"),
          code("git log --oneline"),
          code('f9bfb04 (HEAD -> main) Revert "Change intro"', "be5695b Change intro", "1ae1f60 Add about page"),
          p("Nothing is erased. The mistake and the fix both stay in the history."),
          callout("If the history fills the screen and seems stuck, press `q` to get out."),
        ),
      ],
    },
    {
      title: "Working with others",
      lessons: [
        lesson(
          "Branches",
          p("A **branch** is a separate line of work. You can try an idea without touching the main version."),
          p("Make a branch called `new-intro` and move onto it."),
          code("git switch -c new-intro"),
          code("Switched to a new branch 'new-intro'"),
          p("Open `about.txt`, change the line to `I design posters and apps for small shops.` and save. Then commit it."),
          code("git add about.txt", 'git commit -m "Say who I work for"'),
          code("[new-intro af08eee] Say who I work for", " 1 file changed, 1 insertion(+), 1 deletion(-)"),
          p("Now go back to the main version."),
          code("git switch main"),
          code("Switched to branch 'main'"),
          p("Open `about.txt`. The old line is there. Your new line is safe on the other branch."),
          callout("Commit before you switch. A change you haven't committed can follow you to the other branch."),
          heading(2, "Merge the idea"),
          p("You like the new line. **Merge** brings it into the branch you are on, which is `main`."),
          code("git merge new-intro"),
          code("Updating f9bfb04..af08eee", "Fast-forward", " about.txt | 2 +-", " 1 file changed, 1 insertion(+), 1 deletion(-)"),
          p("*Fast-forward* means `main` had no new commits of its own, so Git moves it ahead to your work."),
          p("The branch has done its job, so delete it."),
          code("git branch -d new-intro"),
          code("Deleted branch new-intro (was af08eee)."),
          p("When an idea doesn't work, you skip the merge and run `git branch -D new-intro` instead. The capital `D` deletes a branch that was never merged, along with its work."),
        ),
        lesson(
          "Pull requests",
          p("A **pull request** asks someone to look at your branch before it goes into `main`. It happens on GitHub."),
          heading(2, "Put your project on GitHub"),
          p("Sign up at [github.com](https://github.com/). Create a new, empty repository called `portfolio`, without adding any files to it. Then connect your folder to it, using your GitHub username."),
          code("git remote add origin https://github.com/YOUR-NAME/portfolio.git", "git push -u origin main"),
          p("**Push** sends your commits to GitHub. The first time, Git asks you to sign in. The output ends like this:"),
          code("To https://github.com/YOUR-NAME/portfolio.git", " * [new branch]      main -> main", "branch 'main' set up to track 'origin/main'."),
          callout("GitHub doesn't accept your account password in the terminal. If Git asks for a password, search GitHub's help for *personal access token*."),
          heading(2, "Ask for a review"),
          p("Make a branch for your change."),
          code("git switch -c add-contact"),
          p("Add the line `Email: sam@example.com` to `about.txt` and save. Then commit and push."),
          code("git add about.txt", 'git commit -m "Add contact email"', "git push -u origin add-contact"),
          p("Open your repository on GitHub and start a pull request for `add-contact`, under **Pull requests**. It shows:"),
          bullets("every line you changed", "a place to comment on each line", "a way to merge when everyone is happy"),
          p("Merge it on the website. Then bring the result back to your computer."),
          heading(3, "Update your copy"),
          code("git switch main", "git pull"),
          p("The answer ends like this:"),
          code("Fast-forward", " about.txt | 1 +", " 1 file changed, 1 insertion(+)"),
          callout("Keep pull requests small. Ten lines get a real review. A thousand get a thumbs up."),
        ),
      ],
    },
  ],
};
