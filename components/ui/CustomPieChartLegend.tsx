import React from 'react';

interface CustomPieChartLegendProps {
    labels: string[];
    colors: string[]; // Expected to be Chart.js dataset's backgroundColor array for pie charts
}

export const CustomPieChartLegend: React.FC<CustomPieChartLegendProps> = ({ labels, colors }) => {
    // Ensure labels and colors are provided, not empty, and have matching lengths
    if (!labels || !colors || labels.length === 0 || colors.length === 0 || labels.length !== colors.length) {
        // console.warn('CustomPieChartLegend: Invalid props.', { labels, colors });
        return null;
    }

    return (
        <div className="flex flex-col space-y-1.5">
            {labels.map((label, index) => (
                <div
                    key={`${label}-${index}`}
                    className="flex items-center"
                    style={{ fontSize: '11px' }}
                >
                    <span
                        className="inline-block mr-2.5 rounded-sm"
                        style={{
                            backgroundColor: colors[index],
                            width: '10px',
                            height: '10px',
                        }}
                    ></span>
                    <span className="text-gray-700 dark:text-gray-300 font-medium">{label}</span>
                </div>
            ))}
        </div>
    );
};
