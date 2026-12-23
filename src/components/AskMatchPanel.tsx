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
      className="space-y-4 rounded-lg border border-[#E2E5E0] bg-white p-4"
    >
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111815]">
          <HelpCircle className="h-4 w-4 text-[#0B6E4F]" aria-hidden="true" />
          <span>Ask the Match</span>
        </h2>
        <p className="mt-1 text-xs text-[#4B5550]">
          Answers strictly from stored ball-by-ball records. Questions outside recorded data are refused.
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
          className="min-w-0 flex-1 rounded-md border border-[#CBD1C7] bg-white px-3 py-2 text-sm text-[#111815] placeholder:text-[#6B746F] focus:border-[#0B6E4F] focus:outline-none"
        />
        {voice.supported && (
          <button
            type="button"
            onClick={voice.listening ? voice.stop : voice.start}
            aria-label={voice.listening ? 'Stop voice input' : 'Ask by voice'}
            aria-pressed={voice.listening}
            className={`inline-flex shrink-0 items-center justify-center rounded-md border px-2.5 py-2 transition-colors cursor-pointer ${
              voice.listening
                ? 'border-red-300 bg-red-50 text-red-700'
                : 'border-[#CBD1C7] bg-white text-[#111815] hover:bg-[#F1F3EF]'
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
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0B6E4F] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#09573F] disabled:opacity-50 cursor-pointer"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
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
            className="rounded-full border border-[#E2E5E0] bg-[#F6F7F5] px-2.5 py-1 text-xs font-medium text-[#111815] hover:bg-[#ECEFEA] disabled:opacity-50 cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {history.length > 0 && (
        <div className="space-y-2.5 border-t border-[#ECEFEA] pt-3">
          {history.map((item) => (
            <article
              key={item.id}
              className={`rounded-md border p-3 text-sm ${
                item.refused
                  ? 'border-amber-200 bg-amber-50/60'
                  : 'border-[#E2E5E0] bg-[#FAFBF9]'
              }`}
            >
              <p className="text-xs font-semibold text-[#4B5550]">Q: {item.question}</p>
              <p className="mt-1.5 leading-relaxed text-[#111815]">{item.answer}</p>
              {typeof item.dataPointsUsed === 'number' && (
                <p className="mt-1.5 text-[11px] text-[#6B746F] tabular-nums">
                  {item.refused
                    ? 'Refused: outside recorded match data'
                    : `Grounded in ${item.dataPointsUsed} stored deliver${item.dataPointsUsed === 1 ? 'y' : 'ies'}`}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
