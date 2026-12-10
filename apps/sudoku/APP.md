# Sudoku

The Wandesk desktop can call the following actions in the open game window.

- `status()` returns the difficulty, selected cell, and pause state.
- `undo()` uses the same undo operation as the game controls.

Read the position with `return app.status()` before acting on a game in progress.
