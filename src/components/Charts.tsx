'use client';

import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { CurrencySymbol, ThemeId } from '@/types/expense';

function getThemeChartPalette(theme: ThemeId) {
  if (theme === 'light') {
    return {
      grid: 'rgba(15, 23, 42, 0.07)',
      tick: '#475569',
      doughnutBorder: '#ffffff',
    };
  }
  return {
    grid: 'rgba(255, 255, 255, 0.06)',
    tick: '#9ca3af',
    doughnutBorder: theme === 'midnight' ? '#131b2e' : '#16161c',
  };
}

interface WeeklyBarChartProps {
  labels: string[];
  amounts: number[];
  currency: CurrencySymbol;
  theme: ThemeId;
}

export function WeeklyBarChart({ labels, amounts, currency, theme }: WeeklyBarChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) chartRef.current.destroy();

    const palette = getThemeChartPalette(theme);

    chartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            data: amounts,
            backgroundColor: 'rgba(99, 102, 241, 0.72)',
            hoverBackgroundColor: 'rgba(16, 185, 129, 0.85)',
            borderColor: 'rgba(99, 102, 241, 1)',
            borderWidth: 1,
            borderRadius: 8,
            borderSkipped: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${currency}${Number(ctx.parsed.y || 0).toFixed(2)}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: palette.tick, font: { size: 10, weight: 500 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: palette.grid },
            border: { display: false },
            ticks: {
              color: palette.tick,
              font: { size: 10 },
              callback: (v) => `${currency}${v}`,
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [labels, amounts, currency, theme]);

  return <canvas ref={canvasRef} />;
}

interface CategoryDoughnutChartProps {
  entries: [string, number][];
  currency: CurrencySymbol;
  theme: ThemeId;
}

const DOUGHNUT_COLORS = ['#6366f1', '#10b981', '#f97316', '#a855f7', '#f59e0b', '#ec4899'];

export function CategoryDoughnutChart({ entries, currency, theme }: CategoryDoughnutChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || entries.length === 0) return;
    if (chartRef.current) chartRef.current.destroy();

    const palette = getThemeChartPalette(theme);

    chartRef.current = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: entries.map((e) => e[0]),
        datasets: [
          {
            data: entries.map((e) => parseFloat(e[1].toFixed(2))),
            backgroundColor: DOUGHNUT_COLORS,
            borderColor: palette.doughnutBorder,
            borderWidth: 3,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        responsive: true,
        cutout: '68%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: palette.tick,
              font: { size: 10, weight: 500 },
              usePointStyle: true,
              pointStyle: 'circle',
              boxWidth: 8,
              padding: 10,
            },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${currency}${Number(ctx.parsed || 0).toFixed(2)}`,
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [entries, currency, theme]);

  if (entries.length === 0) {
    return (
      <div className="flex h-36 flex-col items-center justify-center text-center text-xs text-[var(--text-muted)]">
        <span className="mb-1 text-xl">📊</span>
        No category data yet
      </div>
    );
  }

  return <canvas ref={canvasRef} />;
}

interface ItemPriceLineChartProps {
  labels: string[];
  prices: number[];
  currency: CurrencySymbol;
  theme: ThemeId;
}

export function ItemPriceLineChart({ labels, prices, currency, theme }: ItemPriceLineChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) chartRef.current.destroy();

    const palette = getThemeChartPalette(theme);

    chartRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            data: prices,
            borderColor: '#6366f1',
            backgroundColor: 'rgba(99, 102, 241, 0.16)',
            tension: 0.32,
            fill: true,
            pointBackgroundColor: '#10b981',
            pointBorderColor: '#ffffff',
            pointBorderWidth: 1.5,
            pointRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${currency}${Number(ctx.parsed.y || 0).toFixed(2)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: palette.tick, font: { size: 9 } },
            grid: { display: false },
          },
          y: {
            ticks: {
              color: palette.tick,
              font: { size: 9 },
              callback: (v) => `${currency}${v}`,
            },
            grid: { color: palette.grid },
            border: { display: false },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [labels, prices, currency, theme]);

  return <canvas ref={canvasRef} height={130} />;
}
