const API_KEY = "9f8e7d6c5b4a39281706f5e4d3c2b1a0";

export async function forecast(city: string): Promise<unknown> {
  const response = await fetch(`https://api.example.com/forecast?city=${encodeURIComponent(city)}`, {
    headers: { Authorization: `Bearer ${API_KEY}` },
  });
  return response.json();
}
