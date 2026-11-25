'use client';

import DiscCascadeCarousel, { type DiscCascadeItem } from '@/components/ui/disc-cascade-carousel';

const u = (id: string) =>
  'https://images.unsplash.com/photo-' + id + '?q=80&w=600&h=600&auto=format&fit=crop';

const records: DiscCascadeItem[] = [
  {
    title: 'Cable Car',
    src: u('1489599849927-2ee91cede3ba'),
    credits: [
      { label: 'Side A', value: 'Ascent' },
      { label: 'Year', value: '2018' },
      { label: 'Length', value: '41 min' },
    ],
    reviews: [
      { source: 'Low Fidelity', quote: 'Climbs and never stops' },
      { source: 'The Wax', quote: 'A record for windows', stars: 4 },
    ],
  },
  {
    title: 'Pale House',
    src: u('1440404653325-ab127d49abc1'),
    labelStyle: 'block',
    credits: [
      { label: 'Side A', value: 'Rooms' },
      { label: 'Year', value: '2019' },
      { label: 'Length', value: '38 min' },
    ],
    reviews: [
      { source: 'Groove Notes', quote: 'Sunlit and spare' },
      { source: 'Low Fidelity', quote: 'Every song a doorway' },
    ],
  },
  {
    title: 'Cherry Season',
    src: u('1536440136628-849c177e76a1'),
    credits: [
      { label: 'Side A', value: 'Blossom' },
      { label: 'Year', value: '2020' },
      { label: 'Length', value: '44 min' },
    ],
    reviews: [
      { source: 'The Wax', quote: 'Soft as April' },
      { source: 'Groove Notes', quote: 'Pink noise, perfected' },
    ],
  },
  {
    title: 'Bottle Shop',
    src: u('1478720568477-152d9b164e26'),
    credits: [
      { label: 'Side A', value: 'Last Call' },
      { label: 'Year', value: '2021' },
      { label: 'Length', value: '36 min' },
    ],
    reviews: [
      { source: 'Low Fidelity', quote: 'Fizzes from the first bar' },
      { source: 'The Wax', quote: 'Bright, sweet, gone', stars: 4 },
    ],
  },
  {
    title: 'Tree-Lined Road',
    src: u('1485846234645-a62644f84728'),
    labelStyle: 'block',
    credits: [
      { label: 'Side A', value: 'Mile One' },
      { label: 'Year', value: '2022' },
      { label: 'Length', value: '52 min' },
    ],
    reviews: [
      { source: 'Groove Notes', quote: 'Made for the long way home' },
      { source: 'Low Fidelity', quote: 'Shade and motion' },
    ],
  },
  {
    title: 'Window Seat',
    src: u('1517604931442-7e0c8ed2963c'),
    credits: [
      { label: 'Side A', value: '7A' },
      { label: 'Year', value: '2023' },
      { label: 'Length', value: '40 min' },
    ],
    reviews: [
      { source: 'The Wax', quote: 'The view does the talking' },
      { source: 'Groove Notes', quote: 'Gentle velocity' },
    ],
  },
  {
    title: 'Low Tide',
    src: u('1594909122845-11baa739d71f'),
    credits: [
      { label: 'Side A', value: 'Gulls' },
      { label: 'Year', value: '2024' },
      { label: 'Length', value: '47 min' },
    ],
    reviews: [
      { source: 'Low Fidelity', quote: 'Salt air on tape' },
      { source: 'The Wax', quote: 'Wide open, wind-blown' },
    ],
  },
];

export default function Demo() {
  return (
    <div style={{ width: '100%' }}>
      <DiscCascadeCarousel
        items={records}
        brand="side/b"
        nav={[{ label: 'Records' }, { label: 'Sessions' }]}
        indexLabel="Catalogue"
        defaultIndex={1}
        loop
        autoplay={3600}
        background="radial-gradient(120% 90% at 50% 40%, #1d1d21, #0b0b0d)"
        color="#ecebe7"
        fontHref="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Inter:wght@400;600;800&family=Oswald:wght@600;700&display=swap"
        hint="Drag · ← →"
        ariaLabel="Record catalogue"
      />
    </div>
  );
}
