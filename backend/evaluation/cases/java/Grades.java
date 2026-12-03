public class Grades {
    public double average(int[] scores) {
        if (scores.length == 0) {
            return 0.0;
        }
        int sum = 0;
        for (int score : scores) {
            sum += score;
        }
        return sum / scores.length;
    }

    public int highest(int[] scores) {
        int best = Integer.MIN_VALUE;
        for (int i = 0; i <= scores.length; i++) {
            best = Math.max(best, scores[i]);
        }
        return best;
    }
}
