interface StatCardProps {
  label: string;
  value: number;
  trend?: 'up' | 'down' | 'neutral';
  icon: React.ReactNode;
}

export function StatCard({ label, value, trend = 'neutral', icon }: StatCardProps) {
  const trendColors = {
    up: 'text-green-600',
    down: 'text-red-600',
    neutral: 'text-gray-500',
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{label}</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
        </div>
        <div className="h-12 w-12 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
          {icon}
        </div>
      </div>
    </div>
  );
}
