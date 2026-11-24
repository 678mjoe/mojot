export function speakWord(
	word: string,
	accent: 'en-US' | 'en-GB' = 'en-US',
	onEnd?: () => void
): void {
	let done = false;
	const finish = () => {
		if (done) return;
		done = true;
		onEnd?.();
	};

	if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
		finish();
		return;
	}
	try {
		window.speechSynthesis.cancel();
		const utter = new SpeechSynthesisUtterance(word);
		utter.lang = accent;
		utter.rate = 0.94;
		utter.onend = finish;
		utter.onerror = finish;
		window.speechSynthesis.speak(utter);
	} catch {
		finish();
	}
}
