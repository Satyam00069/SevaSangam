import { BicepCurlAnalyzer } from '@/exercises/bicepCurlAnalyzer';
import { PushupAnalyzer } from '@/exercises/pushupAnalyzer';
import { SquatAnalyzer } from '@/exercises/squatAnalyzer';
import type { ExerciseAnalyzer, ExerciseId } from '@/types/exercise';

export function createExerciseAnalyzer(exerciseId: ExerciseId): ExerciseAnalyzer | null {
  switch (exerciseId) {
    case 'squats':
      return new SquatAnalyzer();
    case 'pushups':
      return new PushupAnalyzer();
    case 'bicep_curls':
      return new BicepCurlAnalyzer();
    case 'shoulder_press':
    case 'lunges':
      return null;
    default:
      return null;
  }
}
