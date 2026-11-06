interface Match {
  id: number;
  role: string;
  company: string;
  source: string;
  match: number;
}

interface TopMatchesTableProps {
  matches: Match[];
}

export function TopMatchesTable({ matches }: TopMatchesTableProps) {
  if (matches.length === 0) {
    return (
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Top Matches</h3>
        <p className="text-gray-500 text-sm">No matches found yet. Complete your profile to see matches.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">Top Matches</h3>
      <div className="space-y-3">
        {matches.map((match) => (
          <div
            key={match.id}
            className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <div className="flex-1">
              <p className="font-medium text-gray-900">{match.role}</p>
              <p className="text-sm text-gray-500">{match.company}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium px-2 py-1 rounded-full bg-purple-100 text-purple-700">
                {match.source}
              </span>
              <span className="text-sm font-bold text-green-600">{match.match}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
