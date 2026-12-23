# Contributor rules

1. **Never commit wiki content.** Nothing from `content/` goes into a commit, branch name, issue, pull request, test, fixture or screenshot: no real project names, descriptions or images. Use `sample-content/`, which is entirely fictional. Never use `git add -f`.
2. No secrets, private hostnames, IP addresses, email addresses or home-folder paths in the repository.
3. Read `docs/ARCHITECTURE.md`, `docs/CONTENT.md` and `docs/DESIGN.md` before starting an issue. They are the contract between issues that are built in parallel.
4. Only edit files your issue owns (listed in the issue and in `docs/ARCHITECTURE.md`). If you need a change elsewhere, say so in the pull request instead of making it.
5. One branch per issue, named `issue-<number>-<slug>`. The pull request body says `Closes #<number>`, what was checked and how, and includes screenshots only of sample content.
6. Commit at natural checkpoints with clear messages. Author commits as the repository owner's GitHub account, with no co-author or generated-by trailers. Pull requests are merged with a merge commit, not squashed.
7. `pnpm verify` must pass before you ask for review.
8. No new dependency without a reason in the pull request. No third-party requests at runtime: no CDN, web font service or analytics.
