/** Wie sich die Strecke am Pedal anfühlt: Streckensteigung → Steigung für den Trainer. */

/** Grenzen des D100, siehe docs/TRAINER.md */
export const TRAINER_MAX_GRADE = 6
const TRAINER_MIN_GRADE = -3
/** Bis hierhin kommt die Steigung 1:1 an, darüber wird gestaucht. */
const LINEAR_UNTIL = 4
/** Diese Streckensteigung entspricht dem Maximum des Trainers. */
const COMPRESS_FROM = 12

/** So viel leichter wird es während eines Boosts (Prozentpunkte). */
export const BOOST_GRADE_RELIEF = 2.5

export function compressGrade(grade: number): number {
  if (grade > LINEAR_UNTIL) {
    const slope = (TRAINER_MAX_GRADE - LINEAR_UNTIL) / (COMPRESS_FROM - LINEAR_UNTIL)
    return Math.min(TRAINER_MAX_GRADE, LINEAR_UNTIL + (grade - LINEAR_UNTIL) * slope)
  }
  return Math.max(TRAINER_MIN_GRADE, grade < 0 ? grade * 0.5 : grade)
}

/** `offset` ist die Anpassung des Fahrers mit den Pfeiltasten. */
export function trainerGrade(courseGrade: number, boostActive: boolean, offset: number): number {
  const felt = compressGrade(courseGrade) - (boostActive ? BOOST_GRADE_RELIEF : 0) + offset
  return Math.max(TRAINER_MIN_GRADE, Math.min(TRAINER_MAX_GRADE, felt))
}
