# Implementation Prompt: El Cortez Blackjack Hi-Lo Card Counting & Basic Strategy Trainer

Build a complete, production-ready, 100% client-side **El Cortez Las Vegas Blackjack Hi-Lo Card Counting & Basic Strategy Trainer** web application in this repository.

Before writing code, read and honor the repository's canonical domain vocabulary in [`GLOSSARY.md`](./GLOSSARY.md) and architectural decision in [`docs/adr/0001-client-side-react-typescript-spa.md`](./docs/adr/0001-client-side-react-typescript-spa.md). Use the exact domain terms from `GLOSSARY.md` (`Rule Preset`, `Shoe`, `Pitch Game`, `Hole Card`, `Discard Tray`, `Cut Card`, `Penetration`, `Basic Strategy`, `Hi-Lo`, `Running Count`, `True Count`, `Bet Ramp`, `Bet Spread`, `Player Edge`, `Bankroll`, `Expected Value`, `Risk of Ruin`, `Pit Heat`, `Back-Off`, `Coaching Mode`, `Count Checkpoint`) consistently across TypeScript types, module names, and UI labels.

---

## 1. Tech Stack & Project Structure

- **Stack**: Vite + React + TypeScript (100% browser-only SPA, zero backend, compiles to static HTML/CSS/JS).
- **Persistence**: Versioned `localStorage` store for user settings, custom **Bet Ramps**, **Bankroll**, session logs, and cumulative skill statistics, plus **Export JSON / Import JSON / Selective Reset** controls.
- **Testing**: Vitest unit test suite covering all rule edge cases, exact **Basic Strategy** lookup cells across presets, observable-only **Running Count** / **True Count** math, **Bet Ramp** & **Player Edge** calculations, and multi-hand split state transitions.
- **Architecture**: Strictly separate pure functional domain logic (`src/engine/`) from React presentation components (`src/components/`):
  - `src/engine/rules.ts` — **Rule Preset** definitions and legal action validators.
  - `src/engine/shoe.ts` — Fisher-Yates **Shoe** generator, burn card, **Cut Card** / **Penetration**, and **Discard Tray** accounting.
  - `src/engine/basicStrategy.ts` — Exact Wizard-of-Odds verified lookup tables (`2D_H17_NDAS`, `2D_H17_DAS`, `6D_H17_DAS`), multi-card `Dh`/`Ds` fallbacks, and cross-preset diff metadata.
  - `src/engine/counting.ts` — **Hi-Lo** card values, observable-only **Running Count**, half-deck **Discard Tray** estimation, and floored integer **True Count**.
  - `src/engine/betting.ts` — **Bet Ramp** presets, **Player Edge**, hand **Expected Value**, **Bankroll** & **Risk of Ruin** estimator, and **Pit Heat** / **Back-Off** model.
  - `src/engine/gameMachine.ts` — Deterministic Blackjack round state machine (betting, dealing, insurance, dealer peek, player actions, up-to-4-hand splits, simulated tablemates, dealer H17 draw, settlement).
  - `src/engine/stats.ts` — Persistent analytics reducer (rule-filtered accuracy, hand heatmap matrix, EV mistake cost, counting error metrics, countdown speed).

---

## 2. El Cortez Las Vegas Rule Presets

Support **two primary El Cortez Rule Presets** (plus a 1-click `DAS` limit toggle on Double-Deck):

### Preset A (Default): El Cortez Double-Deck (`2D`)
- **Decks**: `2` (104 cards).
- **Blackjack Payout**: `3:2` (natural two-card 21 on initial deal only).
- **Dealer Soft 17**: **Dealer Hits Soft 17 (`H17`)** (e.g., dealer `A-6` or `A-2-4` must hit; stands on hard 17+ and soft 18+).
- **Doubling**: Double on Any initial 2 cards (`DA2`).
- **Double After Split (`DAS` Toggle)**:
  - **Default = `NDAS` (No Double After Split)**, matching El Cortez's main-floor under-$50 minimum tables (default table limits: `$15` min – `$500` max).
  - **Optional Toggle = `DAS` Allowed**, matching El Cortez's `$50+` minimum Double-Deck tables (automatically switches the active Basic Strategy table between `2D_H17_NDAS` and `2D_H17_DAS`).
- **Splitting**:
  - Split any pair of equal rank or any two 10-value cards (`10, J, Q, K`) up to **4 hands total** (`3` resplits).
  - **No Resplitting Aces (`NRSA`)**: Aces can only be split once into 2 hands.
  - **Split Aces**: Receive **exactly 1 card** each; cannot hit or double; a 10-value card drawn to a split Ace counts as ordinary `21` (`1:1`), not a `3:2` natural Blackjack. (A two-card 21 after splitting 10s also pays `1:1`, not `3:2`.)
- **Surrender**: **No Surrender** (`Late Surrender = false`).
- **Dealer Peek & Insurance**:
  - Dealer checks **Hole Card** for Blackjack whenever showing `A` or `10`-value upcard (`OBO` — Original Bets Only lost to dealer Blackjack).
  - When dealer shows `A`, prompt **Insurance** (pays `2:1`, costs half original wager; shown as **Even Money** prompt when player holds a natural Blackjack).
- **Shuffle, Burn & Penetration**:
  - Burn `1` card face-down into the **Discard Tray** after every shuffle (unobserved—excluded from **Running Count**!).
  - Default **Penetration**: `62%` (~64 cards dealt before **Cut Card**, adjustable `50%–75%`). When the **Cut Card** is reached mid-round, finish the current round completely before shuffling.
- **Dealing Visibility (`Pitch Game` Realism)**:
  - **Default**: Deal player and tablemate cards **face-up** for clear counting practice.
  - **Authentic Face-Down Pitch Toggle**: When enabled on Double-Deck, simulated tablemates' initial two cards are dealt **face-down** (**Hole Cards**). A tablemate's hidden initial cards flip face-up (and enter the observable **Running Count**) only at the exact moment that tablemate:
    1. Busts (`> 21`),
    2. Splits a pair or Doubles Down, or
    3. Reaches end-of-round dealer settlement (when the dealer turns over tucked standing hands).

### Preset B: El Cortez 6-Deck Shoe (`6D`)
- **Decks**: `6` (312 cards).
- **Blackjack Payout**: `3:2`.
- **Dealer Soft 17**: **Dealer Hits Soft 17 (`H17`)**.
- **Doubling**: `DA2` and **Double After Split (`DAS`) Always Enabled**.
- **Splitting**: Resplit up to **4 hands total**, **`NRSA`**, 1 card only on split Aces.
- **Surrender**: **No Surrender**.
- **Dealer Peek & Insurance**: Same as Double-Deck.
- **Burn & Penetration**: Burn `1` card face-down; default **Penetration** `75%` (~234 cards dealt before **Cut Card**, adjustable `60%–85%`).
- **Dealing Visibility**: All player and simulated tablemate initial cards are always dealt **face-up**; only the dealer's **Hole Card** is face-down until dealer play/peek.

---

## 3. Pure Basic Strategy Engine (Zero Count Deviations)

Grade all hand decisions strictly against **pure rule-specific Basic Strategy**, completely independent of the **Running Count** or **True Count** (do **not** implement Illustrious 18 or count-based play deviations).

### Insurance & Even Money Rule
- Whenever the dealer's upcard is `A`, **Decline Insurance** (and **Decline Even Money** when holding a natural Blackjack) is **100% always** the sole correct **Basic Strategy** action, even at high positive counts. Taking Insurance/Even Money is always logged as a Basic Strategy mistake.

### Action Resolution Order & Fallbacks
1. **Pairs** (evaluated first ONLY when hand has 2 cards of equal blackjack value AND player currently has `< 4` split hands, and not post-split Aces).
   - If player is already at the maximum `4` split hands and receives another pair (e.g., `8,8` or `2,2`), splitting is illegal—fall back to evaluating the hand by its **Hard Total** (`16` or `4`).
2. **Soft Totals** (any hand containing an Ace currently counted as `11`, e.g., `A,7` = Soft 18, or 3-card `A,2,5` = Soft 18).
3. **Hard Totals** (all other hands, `4–21`).
4. **Conditional Double Codes (`Dh` vs `Ds`)**:
   - `Dh`: **Double Down** if doubling is currently legal (2-card hand, and either not post-split or `DAS` is enabled); otherwise **Hit** (e.g., 3-card `2-3-4` Hard 9 vs `5` -> **Hit**; post-split `6-5` Hard 11 vs `6` under `NDAS` -> **Hit**; 3-card `A-2-4` Soft 17 vs `4` -> **Hit**).
   - `Ds`: **Double Down** if doubling is currently legal; otherwise **Stand** (e.g., 3-card `A-2-5` Soft 18 vs `6` -> **Stand**; post-split `A-7` Soft 18 vs `5` under `NDAS` -> **Stand**; 3-card `A-3-5` Soft 19 vs `6` -> **Stand**).

### Verified Basic Strategy Matrices (`Dealer Upcard: 2, 3, 4, 5, 6, 7, 8, 9, 10, A`)

#### Hard Totals (`H17`, No Surrender)
- **`4–8`**: `H` vs `2–A` (both `2D` and `6D`).
- **`9`**:
  - `2D` (`NDAS` & `DAS`): `Dh` vs `2, 3, 4, 5, 6`; `H` vs `7, 8, 9, 10, A`.
  - `6D` (`DAS`): `H` vs `2`; `Dh` vs `3, 4, 5, 6`; `H` vs `7, 8, 9, 10, A`. *(Diff cell: `9 vs 2`)*
- **`10`**: `Dh` vs `2, 3, 4, 5, 6, 7, 8, 9`; `H` vs `10, A` (both `2D` and `6D`).
- **`11`**: `Dh` vs `2, 3, 4, 5, 6, 7, 8, 9, 10, A` (both `2D` and `6D` — doubles vs `A` because `H17`).
- **`12`**: `H` vs `2, 3`; `S` vs `4, 5, 6`; `H` vs `7, 8, 9, 10, A` (both `2D` and `6D`).
- **`13–16`**: `S` vs `2, 3, 4, 5, 6`; `H` vs `7, 8, 9, 10, A` (both `2D` and `6D`, since No Surrender).
- **`17–21`**: `S` vs `2–A` (both `2D` and `6D`).

#### Soft Totals (`H17`, No Surrender)
- **`A,2` (Soft 13)**: `H` vs `2, 3, 4`; `Dh` vs `5, 6`; `H` vs `7, 8, 9, 10, A` (both `2D` and `6D`).
- **`A,3` (Soft 14)**:
  - `2D` (`NDAS` & `DAS`): `H` vs `2, 3`; `Dh` vs `4, 5, 6`; `H` vs `7, 8, 9, 10, A`.
  - `6D` (`DAS`): `H` vs `2, 3, 4`; `Dh` vs `5, 6`; `H` vs `7, 8, 9, 10, A`. *(Diff cell: `A,3 vs 4`)*
- **`A,4` (Soft 15)**: `H` vs `2, 3`; `Dh` vs `4, 5, 6`; `H` vs `7, 8, 9, 10, A` (both `2D` and `6D`).
- **`A,5` (Soft 16)**: `H` vs `2, 3`; `Dh` vs `4, 5, 6`; `H` vs `7, 8, 9, 10, A` (both `2D` and `6D`).
- **`A,6` (Soft 17)**: `H` vs `2`; `Dh` vs `3, 4, 5, 6`; `H` vs `7, 8, 9, 10, A` (both `2D` and `6D`).
- **`A,7` (Soft 18)**: `Ds` vs `2, 3, 4, 5, 6`; `S` vs `7, 8`; `H` vs `9, 10, A` (both `2D` and `6D`).
- **`A,8` (Soft 19)**: `S` vs `2, 3, 4, 5`; `Ds` vs `6`; `S` vs `7, 8, 9, 10, A` (both `2D` and `6D` — doubles vs `6` because `H17`).
- **`A,9` (Soft 20)**: `S` vs `2–A` (both `2D` and `6D`).

#### Pairs (`H17`, No Surrender)
| Pair | `2D H17 NDAS` (`< $50` Default) | `2D H17 DAS` (`$50+` Toggle) | `6D H17 DAS` (Shoe) |
| :--- | :--- | :--- | :--- |
| **`2,2`** | `P` vs `4–7`; `H` vs `2, 3, 8–A` | `P` vs `2–7`; `H` vs `8–A` | `P` vs `2–7`; `H` vs `8–A` |
| **`3,3`** | `P` vs `4–7`; `H` vs `2, 3, 8–A` | `P` vs `2–7`; `H` vs `8–A` | `P` vs `2–7`; `H` vs `8–A` |
| **`4,4`** | `H` vs `2–A` (Never split) | `P` vs `5, 6`; `H` vs `2–4, 7–A` | `P` vs `5, 6`; `H` vs `2–4, 7–A` |
| **`5,5`** | `Dh` vs `2–9`; `H` vs `10, A` | `Dh` vs `2–9`; `H` vs `10, A` | `Dh` vs `2–9`; `H` vs `10, A` |
| **`6,6`** | `P` vs `2–6`; `H` vs `7–A` | `P` vs `2–7`; `H` vs `8–A` | `P` vs `2–6`; `H` vs `7–A` |
| **`7,7`** | `P` vs `2–7`; `H` vs `8–A` | `P` vs `2–8`; `H` vs `9–A` | `P` vs `2–7`; `H` vs `8–A` |
| **`8,8`** | `P` vs `2–A` | `P` vs `2–A` | `P` vs `2–A` |
| **`9,9`** | `P` vs `2–6, 8, 9`; `S` vs `7, 10, A` | `P` vs `2–6, 8, 9`; `S` vs `7, 10, A` | `P` vs `2–6, 8, 9`; `S` vs `7, 10, A` |
| **`10,10`** | `S` vs `2–A` | `S` vs `2–A` | `S` vs `2–A` |
| **`A,A`** | `P` vs `2–A` | `P` vs `2–A` | `P` vs `2–A` |

*(Highlight all **10 cross-chart difference cells**—`Hard 9 vs 2`, `Soft A,3 vs 4`, `2,2 vs 2`, `2,2 vs 3`, `3,3 vs 2`, `3,3 vs 3`, `4,4 vs 5`, `4,4 vs 6`, `6,6 vs 7`, `7,7 vs 8`—inside the in-app **Basic Strategy Reference Chart Drawer** so the user can visually compare `2D NDAS`, `2D DAS`, and `6D DAS`.)*

---

## 4. Hi-Lo Card Counting & True Count Math

- **Hi-Lo Card Tags**:
  - `2, 3, 4, 5, 6` -> **`+1`**
  - `7, 8, 9` -> **`0`**
  - `10, J, Q, K, A` -> **`-1`**
- **Observable-Only Running Count Invariant**:
  - Starts at `0` after every shuffle.
  - Strictly equals the sum of **Hi-Lo** tags of cards that have **visibly appeared face-up** so far in the current **Shoe**.
  - Never include the face-down burn card, the dealer's unflipped **Hole Card**, or unflipped tablemate **Hole Cards** (in Authentic Face-Down **Pitch Game** mode) until the exact state transition where those cards flip face-up.
- **Half-Deck Remaining Estimation & Floored Integer True Count**:
  - Let `observedCardsCount` be the number of cards observed face-up since the shuffle (cards from settled rounds + currently visible face-up cards on the felt; note the 1 face-down burn card sits in the **Discard Tray** visually, while `unseenCards = totalShoeCards - observedCardsCount`).
  - Estimate remaining decks to the nearest **`0.5` deck**, clamped to a minimum of `0.5`:
    `estimatedRemainingDecks = Math.max(0.5, Math.round((unseenCards / 52) * 2) / 2)`
  - Compute **True Count** by flooring to an integer:
    `trueCount = Math.floor(runningCount / estimatedRemainingDecks)`
    *(Note: when accepting a player's **True Count** input during a **Count Checkpoint**, grade exact match against `trueCount`, and also note if their answer was within `±0.5`-deck visual estimation tolerance when the Discard Tray is near a quarter-deck boundary.)*

---

## 5. Betting Suggestions, Advantage Analytics & Pit Heat

### Default Mode-Specific Bet Ramps (User-Editable)
Base unit default: **`$15`** (configurable `$5–$500`, with table min/max validation).

- **El Cortez Double-Deck Default Bet Ramp (`1–6` Bet Spread)**:
  - `TC <= +1`: `1 unit` (`$15`)
  - `TC == +2`: `2 units` (`$30`)
  - `TC == +3`: `4 units` (`$60`)
  - `TC >= +4`: `6 units` (`$90`)
- **El Cortez 6-Deck Shoe Default Bet Ramp (`1–10` Bet Spread)**:
  - `TC <= +1`: `1 unit` (`$15`)
  - `TC == +2`: `2 units` (`$30`)
  - `TC == +3`: `4 units` (`$60`)
  - `TC == +4`: `7 units` (`$105`)
  - `TC >= +5`: `10 units` (`$150`)

### Player Edge (%), Expected Value & Bankroll / Risk of Ruin
- **Base House Edge (`TC = 0`)**:
  - `2D H17 NDAS`: `-0.54%`
  - `2D H17 DAS`: `-0.40%`
  - `6D H17 DAS`: `-0.62%`
- **Live Player Edge (%)**:
  - `playerEdgePct = baseEdgePct + (0.50 * preDealTrueCount)`
  - Pre-deal **Expected Value** for a hand wager $W$: `handEV = W * (playerEdgePct / 100)`, adjusted downward by an estimated strategy-error EV penalty whenever the player makes a suboptimal **Basic Strategy** decision.
- **Bankroll & Risk of Ruin Panel**:
  - Configurable starting/total **Bankroll** (default `$5,000`).
  - Displays current bankroll in dollars and betting units, average wager, theoretical hourly EV (at ~80–100 rounds/hr), Kelly Criterion check, and approximate **Risk of Ruin (%)** for the active **Bet Ramp** and **Rule Preset** (warning clearly when max bet exceeds ~2% of **Bankroll** or RoR exceeds `5%`).

### El Cortez Pit Heat & Non-Destructive Back-Off
- Maintain a `0–100%` **Pit Heat** meter (toggleable ON/OFF, default ON):
  - Increases faster on **Double-Deck** (`1.8x` heat multiplier, reflecting El Cortez's famously sweaty 2-deck pit) than on **6-Deck Shoe** (`1.0x`).
  - Heat triggers: single-hand wager jumps of `>= 4x` previous bet, spreading above `1–6` on `2D` or `1–10` on `6D`, raising bets immediately after a losing hand into high counts, or buying Insurance.
  - Gradually decays during flat-bet (`1 unit`) stretches.
- **At `100%` Pit Heat (`Back-Off`)**:
  - Display an **"El Cortez Pit Boss Back-Off!"** modal listing the specific betting patterns that drew heat (e.g., *"Jumped from $15 to $90 on Double-Deck pitch"*).
  - **Non-destructive choices**: **(1) Dismiss & Continue Current Shoe** (resets heat to `60%` so practice isn't ruined) or **(2) Move to Fresh Table** (reshuffles a new **Shoe** and resets **Pit Heat** to `0%`).

---

## 6. Three Coaching Modes

Allow switching **Coaching Mode** cleanly from the top bar:

1. **Learn Mode**:
   - Live HUD visible at all times: **Running Count**, visual + numeric **Remaining Decks (`0.5` step)**, **True Count**, **Player Edge (%)**, target **Bet Ramp** wager (with 1-click *"Bet Suggested"* button), and an optional *"Show Basic Strategy Hint"* badge before acting.
   - Immediate explanatory feedback toast if the player deviates from **Basic Strategy**.
2. **Practice Mode** (Default):
   - Count HUD hidden during play (with a quick *"Peek Count (`C`)"* button that logs a peek).
   - **Blind Pre-Bet Grading**: Player places chips from their own mental count. Upon clicking **Deal**, if the wager differs from the active **Bet Ramp** for the current pre-deal **True Count**, display a non-blocking feedback banner (e.g., *"Bet $15 — Ramp suggests $30 at TC +2 (RC +3 / ~1.5 decks left)"*).
   - **Immediate Strategy Feedback**: Instant non-blocking alert on any **Basic Strategy** error showing *"You chose Stand on 12 vs 3; Basic Strategy is Hit"*.
   - **Count Checkpoints**: Trigger between settled rounds every `N` rounds (default `3`, configurable `1–10`), at the **Cut Card / end of shoe**, and via an anytime *"Check Count"* button—prompting the user to submit **Running Count** and **True Count**, then revealing the exact breakdown.
3. **Casino Test Mode**:
   - Zero HUD, zero peeks, zero mid-shoe bet or strategy error popups.
   - Silently grades every pre-hand bet against the **Bet Ramp**, every hand action against **Basic Strategy**, plus an unannounced mid-shoe and end-of-shoe **Count Checkpoint**.
   - At the **Cut Card** shuffle, presents a comprehensive **Shoe Debrief Scorecard** (Strategy Accuracy %, Bet-Sizing Accuracy %, Count Audit Score, Net P&L vs. EV, Pit Heat peak, and full mistake list).

---

## 7. Views: Full Table Simulation + 3 Focused Drills + Analytics

Provide a clean top-level navigation switching between **Table**, **Drills**, **Statistics**, **Strategy Chart** (drawer/modal), and **Betting & Rules Settings**:

### View 1: Full Casino Table Simulation
- Classic downtown Las Vegas / El Cortez emerald-and-burgundy felt layout with dealer area at top, proportional **Shoe** (right) and transparent **Discard Tray** (left, rendering stacked card thickness proportional to discarded cards, with optional half-deck tick marks in Learn Mode and unlabelled glass in Practice/Test Mode!), active seat arc (`1` player seat + `0–4` toggleable simulated tablemates who auto-play Basic Strategy at configurable deal speed: `Slow / Normal / Fast / Instant`), chip rack (`$5, $15, $25, $100`, `Clear`, `Rebet`, `2x`), and clear action controls.

### View 2: Three Focused Skill Drills
1. **Deck Countdown Speed Drill**:
   - Select `1 Deck` (52 cards) or `2 Decks` (104 cards); deal `1` or `2` cards per flip; pace either **Manual (`Space` / tap)** or **Auto-Timer (`0.3s–2.0s` per flip)**.
   - Burn `1–3` hidden cards face-down at the start! At the end of the pack, prompt the user for the final **Running Count**, then reveal the hidden burn cards to verify whether their count balanced to `0`. Logs elapsed time (`seconds per deck`) and accuracy.
2. **Basic Strategy Flashcard Drill**:
   - Rapid-fire hand vs. dealer upcard scenarios under the selected **Rule Preset** (`2D NDAS`, `2D DAS`, or `6D DAS`).
   - Filter modes: `All Hands`, `Hard Totals`, `Soft Totals`, `Pairs`, **`2D vs. 6D Differences (10 Trouble Cells)`**, and **`My Weakest Hands`** (weighted dynamically toward hands with `< 90%` historical accuracy in `localStorage`).
3. **True Count & Discard Tray Estimation Drill**:
   - Renders the visual **Discard Tray** filled to a randomized depth (`2D` or `6D`) alongside a randomized **Running Count**; user inputs estimated **Remaining Decks** (`0.5` steps), floored **True Count**, and target **Bet Ramp** wager.

### View 3: Statistics & Skill Check Dashboard
Filterable by **Rule Preset** (`All`, `El Cortez 2D NDAS`, `El Cortez 2D DAS`, `El Cortez 6D DAS`):
- **Basic Strategy Skill**:
  - Overall accuracy %, streak counter, and category split (**Hard %**, **Soft %**, **Pairs %**, **Insurance Discipline %**).
  - **Interactive Hand Heatmap Matrix** (Hard / Soft / Pairs vs. Dealer `2–A`, color-coded green -> amber -> red by accuracy %; clicking any cell shows attempts, accuracy, correct play, and most frequent mistake).
  - **Cumulative EV Lost to Strategy Mistakes** (in units and dollars) + chronological **Mistake Log**.
- **Card Counting & Betting Skill**:
  - **Running Count Checkpoint Accuracy %** & Mean Absolute Error (`MAE`).
  - **True Count / Deck Estimation Accuracy %**.
  - **Deck Countdown Best & Rolling Average Speed** (`seconds / deck`, with `< 25s/deck` casino-ready benchmark badge).
  - **Bet-Sizing Accuracy %** (exact ramp match % and average unit deviation).
- **Bankroll & EV History**:
  - Hands & shoes completed, line/area chart comparing **Actual Net P&L ($)** against **Theoretical Cumulative Expected Value ($)**.

---

## 8. Ergonomics, Keyboard Shortcuts & Quality Bar

- **Full Keyboard Control** (with subtle keycap hints on buttons and `?` shortcut legend):
  - Betting phase: `1–4` add `$5 / $15 / $25 / $100` chips, `Backspace` / `X` Clear bet, `R` Rebet, `Space` or `Enter` Deal.
  - Insurance phase: `N` Decline Insurance / Even Money, `Y` or `I` Take Insurance.
  - Play phase: `H` Hit, `S` Stand, `D` Double Down, `P` Split.
  - Training tools: `C` Check / Peek Count, `G` Toggle Basic Strategy Reference Chart Drawer.
  - Disable global shortcuts cleanly whenever an `<input>` (such as a **Count Checkpoint** numeric field) is focused.
- **Responsive Design**: Crisp, zero-scroll desktop table layout and touch-friendly tablet/mobile layout with high-contrast playing cards (accessible 4-color deck option toggleable alongside classic red/black suits).
- **Definition of Done**:
  1. `npm test` passes automated Vitest suites verifying every cell of `2D_H17_NDAS`, `2D_H17_DAS`, and `6D_H17_DAS` (including 3+ card `Dh`/`Ds` fallbacks and max-4-split cap), observable-only **Running Count** under face-down **Pitch Game** and dealer **Hole Card** states, half-deck floored **True Count**, **Bet Ramp** & **Player Edge** math, and split-Ace 1-card rules.
  2. `npm run build` succeeds with zero TypeScript or Vite bundling errors.
