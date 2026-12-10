# Backgammon

The Wandesk desktop can call the following actions in the open game window.

- `status()` returns the occupied points, side to move, phase, and move history.
- `undo()` uses the same undo operation as the game controls.
- `newGame()` starts a new local game using the current settings.

Read the position with `return app.status()` before acting on a game in progress.
