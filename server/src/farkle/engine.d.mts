export type Side = 0 | 1;
export type State = {
  score: [number, number]; turn: Side; dice: number[]; kept: number; unbanked: number;
  phase: 'roll' | 'choose' | 'done'; winner: Side | null; round: number;
  /** The roll that just ended a turn, and the points it cost. It belongs to the turn numbered `round`. */
  lost?: { side: Side; dice: number[]; points: number; round: number };
  /** The points banked by the winning turn. */
  final?: number;
};
export declare const goal: 10000;
export declare const fresh: () => State;
/** What these dice score together. 0 when any of them does not score. */
export declare function points(dice: number[]): number;
/** What the dice at these positions score together. */
export declare const worth: (dice: number[], chosen: number[]) => number;
/** Every way to choose at least one die, as positions. */
export declare const choices: (dice: number[]) => number[][];
/** The highest-scoring choice, or none when no die scores. */
export declare function best(dice: number[]): number[];
/** These return the same state when the action is not allowed, and keep fields they do not know. */
export declare function roll<S extends State>(state: S, random: () => number): S;
export declare function keep<S extends State>(state: S, chosen: number[]): S;
export declare function bank<S extends State>(state: S): S;
