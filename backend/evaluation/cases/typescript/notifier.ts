export async function notify(send: (message: string) => Promise<void>, message: string): Promise<boolean> {
  try {
    send(message);
    return true;
  } catch (error) {
    console.error("Sending failed", error);
    return false;
  }
}
