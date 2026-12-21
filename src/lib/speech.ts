// Vorlesen mit der Stimme des Geräts. Die vietnamesische Stimme bringt iOS mit; ohne passende Stimme
// bleibt der Knopf weg, denn eine deutsche Stimme läse Unverständliches.

export function canSpeak(): boolean {
  return typeof speechSynthesis !== 'undefined';
}

export function speak(text: string, lang = 'vi-VN'): void {
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  const voice = speechSynthesis.getVoices().find((entry) => entry.lang.replace('_', '-') === lang);
  if (voice) utterance.voice = voice;
  // Etwas langsamer als üblich: Gemeint ist zum Nachsprechen.
  utterance.rate = 0.82;
  speechSynthesis.speak(utterance);
}
