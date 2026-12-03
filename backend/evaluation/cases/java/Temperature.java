public final class Temperature {
    private static final double ABSOLUTE_ZERO_CELSIUS = -273.15;

    private final double celsius;

    public Temperature(double celsius) {
        if (!Double.isFinite(celsius) || celsius < ABSOLUTE_ZERO_CELSIUS) {
            throw new IllegalArgumentException("Not a physical temperature: " + celsius);
        }
        this.celsius = celsius;
    }

    public double toFahrenheit() {
        return celsius * 9.0 / 5.0 + 32.0;
    }
}
