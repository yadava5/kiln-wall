# Legacy designs

Flight Deck and Horizon were part of KilnWall until December 2026. They are kept as they were: the
app does not offer them, `scripts/install.sh` does not copy them, and the checks do not run on them.

To use one again, copy its folder next to the others, where it finds `../_shared/`:

```
cp -R legacy/horizon ~/.config/kiln-wall/designs/
```

It appears in KilnWall's settings window at once. Neither has a layout for a monitor.

| | |
|---|---|
| <img src="media/horizon-loop.webp" alt="Horizon, animated"> **Horizon**<br>The week's limit as a sun arc over a horizon of the last fourteen days. | <img src="media/flightdeck-loop.webp" alt="Flight Deck, animated"> **Flight Deck**<br>A glass cockpit in B612, with Airbus ECAM colour logic. |
