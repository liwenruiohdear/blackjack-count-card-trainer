# Blackjack Card Counting Trainer

A training and skill-assessment environment for mastering **Hi-Lo** card counting, rule-specific **Basic Strategy**, and count-based bet sizing under El Cortez Las Vegas blackjack rules.

## Language

### Table & Rules

**Rule Preset**:
A named configuration of casino table rules—deck count, blackjack payout, dealer soft-17 rule, doubling and splitting permissions, and **Penetration**—that governs legal hand actions and optimal **Basic Strategy**. Scoped to El Cortez Double-Deck and El Cortez 6-Deck **Shoe** games.
_Avoid_: Game mode, table type, variant

**Shoe**:
The shuffled pool of playing cards (two decks in Double-Deck or six decks in 6-Deck) dealt across rounds until the **Cut Card** is reached.
_Avoid_: Deck pool, card stack

**Pitch Game**:
A hand-held dealing format used in El Cortez Double-Deck where player initial cards may be dealt face-down and revealed only upon player action (bust, split, or double) or round settlement.
_Avoid_: Hand-dealt mode, hidden-card deal

**Hole Card**:
A card dealt face-down—either the dealer's unexposed second card or a tablemate's unrevealed initial cards in a **Pitch Game**—excluded from the observable **Running Count** until flipped face-up.
_Avoid_: Hidden card, downcard, secret card

**Discard Tray**:
The transparent rack holding cards from completed rounds, used visually to estimate undealt decks remaining in the **Shoe** when computing the **True Count**.
_Avoid_: Dead pile, used stack, burn pile

**Cut Card**:
A marker inserted into the **Shoe** that signals the final round before a reshuffle once reached during dealing, establishing the table's **Penetration**.
_Avoid_: Shuffle card, stop marker

**Penetration**:
The fraction or count of cards dealt from a **Shoe** before reaching the **Cut Card**.
_Avoid_: Deal depth, shoe usage

### Strategy & Counting

**Basic Strategy**:
The mathematically optimal player action (Hit, Stand, Double Down, Split, or declining Insurance) for every player hand against every dealer upcard under the active **Rule Preset**, independent of the **Running Count** or **True Count**.
_Avoid_: Standard play, default chart, count-adjusted play

**Hi-Lo**:
A balanced card-counting system that assigns `+1` to low cards (`2–6`), `0` to neutral cards (`7–9`), and `-1` to high cards (`10, J, Q, K, A`).
_Avoid_: High-low method, plus-minus system

**Running Count**:
The cumulative sum of **Hi-Lo** values of all visibly exposed cards dealt since the most recent **Shoe** shuffle, starting at `0` and excluding any unflipped **Hole Card**.
_Avoid_: Raw count, current sum

**True Count**:
The **Running Count** divided by the estimated number of undealt decks remaining in the **Shoe** (to half-deck precision) and floored to an integer, normalizing betting advantage across Double-Deck and 6-Deck games.
_Avoid_: Real count, adjusted count, per-deck count

### Betting & Advantage

**Bet Ramp**:
A schedule mapping each floored integer **True Count** bucket to a target wager in units or dollars for the active **Rule Preset**.
_Avoid_: Wager table, bet curve, staking plan

**Bet Spread**:
The ratio between the minimum table wager and the maximum wager defined by a **Bet Ramp** (such as `1–6` on Double-Deck or `1–10` on 6-Deck).
_Avoid_: Bet range, wager multiplier

**Player Edge**:
The player's theoretical percentage return advantage (or house disadvantage when negative) on an upcoming round given the active **Rule Preset** and **True Count**.
_Avoid_: Win probability, odds boost

**Bankroll**:
The total capital dedicated to blackjack play, against which **Bet Ramp** sizing, **Expected Value**, and **Risk of Ruin** are evaluated.
_Avoid_: Wallet, chip balance, account balance

**Expected Value**:
The theoretical long-run net win or loss across played hands based on **Player Edge** and **Basic Strategy** optimality, independent of short-term card variance.
_Avoid_: Theoretical profit, fair result

**Risk of Ruin**:
The statistical probability of exhausting the entire **Bankroll** due to variance under a given **Bet Ramp** and **Rule Preset**.
_Avoid_: Bust probability, bankruptcy chance

**Pit Heat**:
Simulated casino floor scrutiny accumulated from aggressive **Bet Spread** jumps (particularly in El Cortez Double-Deck), indicating **Back-Off** risk.
_Avoid_: Suspicion bar, danger meter, aggro level

**Back-Off**:
A simulated casino pit intervention triggered when **Pit Heat** reaches `100%`, alerting the player that their betting pattern drew counter scrutiny while allowing non-destructive continuation or a table reset.
_Avoid_: Game over, ban screen, kick-out

### Training & Evaluation

**Coaching Mode**:
The active assistance and testing tier—**Learn** (live count and **Basic Strategy** HUD), **Practice** (**Count Checkpoints** and immediate error feedback), or **Casino Test** (no HUD, implicit **Bet Ramp** grading, and end-of-shoe audits).
_Avoid_: Difficulty setting, game level

**Count Checkpoint**:
A training prompt that pauses between or after rounds to ask the player for the current **Running Count** and **True Count**, measuring counting accuracy.
_Avoid_: Count quiz, popup test
