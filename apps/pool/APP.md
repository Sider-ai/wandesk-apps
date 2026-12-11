# Pool (pool)

A 2D physics game of green-felt pool. The app saves the table in the signed-in player’s WanDesk KV storage when a shot starts and when the balls stop. Reopening resumes the saved table.

## Gameplay

Once all balls have come to rest, drag out from the cue ball to aim — pull further for more
power — and release to shoot. Sinking a colored ball scores a point; sinking the cue ball is a
foul and it's automatically respotted. Clearing all the colored balls wins the game.

## Implementation

A single-file canvas + requestAnimationFrame loop. Physics: each ball has position/velocity;
every frame applies friction deceleration, cushion bounces, equal-mass ball-ball elastic
collisions, and capture at six pocket mouths. Layout is responsive to the container size.
