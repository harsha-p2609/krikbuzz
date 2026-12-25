import { useState, type FormEvent } from 'react';
import { HelpCircle, Mic, MicOff, Send } from 'lucide-react';
import { api } from '../lib/api';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { ErrorBanner } from './ErrorBanner';

interface AskHistoryItem {
  id: string;
  question: string;
  answer: string;
  refused?: boolean;
  dataPointsUsed?: number;
}

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'Who has the most wickets?',
  'What is the current run rate?',
  'How many boundaries have been hit?',
];

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AskHistoryItem[]>([]);

  async function submitQuestion(rawQuestion: string) {
    const clean = rawQuestion.trim();
    if (!clean || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await api.askMatch(matchId, clean);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          question: clean,
          answer: res.answer,
          refused: res.refused,
          dataPointsUsed: res.dataPointsUsed,
        },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query match data.');
    } finally {
      setLoading(false);
    }
  }

  const voice = useVoiceInput((transcript) => {
    setQuestion(transcript);
    submitQuestion(transcript);
  });

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuestion(question);
  }

  return (
    <section
      aria-label="Ask the match"
      className="space-y-4 rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] p-4"
    >
      <div>
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#F5F5F2]">
          <HelpCircle className="h-4 w-4 text-[#FF7939]" aria-hidden="true" />
          <span>Match Stats Q&amp;A</span>
        </h2>
        <p className="mt-1.5 text-xs text-[#929292]">
          Grounded strictly in stored ball-by-ball records. Questions outside recorded data are refused.
        </p>
      </div>

      <form onSubmit={handleFormSubmit} className="flex gap-2">
        <label htmlFor="ask-match-input" className="sr-only">
          Ask a question about this match
        </label>
        <input
          id="ask-match-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, top scorer, bowler, wickets..."
          disabled={loading}
          className="min-w-0 flex-1 rounded-md border border-[#2C2C2C] bg-[#151515] px-3 py-2 text-sm text-[#F5F5F2] placeholder:text-[#6E6E6E] focus:border-[#FF7939] focus:outline-none"
        />
        {voice.supported && (
          <button
            type="button"
            onClick={voice.listening ? voice.stop : voice.start}
            aria-label={voice.listening ? 'Stop voice input' : 'Ask by voice'}
            aria-pressed={voice.listening}
            className={`inline-flex shrink-0 items-center justify-center rounded-md border px-2.5 py-2 transition-colors cursor-pointer ${
              voice.listening
                ? 'border-[#5C2323] bg-[#2A1414] text-[#EF4444]'
                : 'border-[#2C2C2C] bg-[#242424] text-[#F5F5F2] hover:border-[#3C3C3C]'
            }`}
          >
            {voice.listening ? (
              <MicOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Mic className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#FF7939] px-3.5 py-2 text-xs font-bold uppercase tracking-[0.05em] text-[#151515] transition-colors hover:bg-[#E86629] disabled:opacity-50 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{loading ? 'Checking...' : 'Ask'}</span>
        </button>
      </form>

      {voice.error && <ErrorBanner message={voice.error} tone="warning" />}
      {error && <ErrorBanner message={error} />}

      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => submitQuestion(q)}
            disabled={loading}
            className="rounded-full border border-[#2C2C2C] bg-[#151515] px-3 py-1 text-xs font-medium text-[#C8C8C4] transition-colors hover:border-[#593221] hover:text-[#FF7939] disabled:opacity-50 cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {history.length > 0 && (
        <div className="space-y-2.5 border-t border-[#2C2C2C] pt-3">
          {history.map((item) => (
            <article
              key={item.id}
              className={`animate-feed-in rounded-md border p-3.5 text-sm ${
                item.refused
                  ? 'border-[#593221] bg-[#281B15]/60'
                  : 'border-[#2C2C2C] bg-[#151515]'
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#929292]">
                Query: <span className="normal-case tracking-normal text-[#F5F5F2]">{item.question}</span>
              </p>
              <p className="mt-2 leading-relaxed text-[#F5F5F2]">{item.answer}</p>
              {typeof item.dataPointsUsed === 'number' && (
                <p className="mt-2 text-[11px] text-[#737373] tabular-nums">
                  {item.refused
                    ? 'Refused: outside recorded match data'
                    : `Source: ${item.dataPointsUsed} stored deliver${item.dataPointsUsed === 1 ? 'y' : 'ies'}`}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
