This conversation belongs to a Grok project. The project's files are mounted at `/workspace/artifacts` — look there for user-provided sources before concluding the workspace has no project files. Files written there persist to the project across conversations.

The app bundle is split. See ARCHITECTURE.md for file ownership and load order.
Do not merge `public/js/` back into `public/jarvis.html`.
Bump `?v=` in the loader in `public/jarvis.html` when a `public/js/` file changes.
