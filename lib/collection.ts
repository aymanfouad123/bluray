export interface Movie {
  id: string;
  title: string;
  year?: string;
  director?: string;
  poster: string;
  fallbackPoster?: string;
  accent: string;
}
export const seeds: Movie[] = [
  {
    id: 'whiplash',
    title: 'Whiplash',
    year: '2014',
    director: 'Damien Chazelle',
    poster: 'https://image.tmdb.org/t/p/w780/7fn624j5lj3xTme2SgiLCeuedmO.jpg',
    accent: '#c69545',
  },
  {
    id: 'grand-budapest',
    title: 'The Grand Budapest Hotel',
    year: '2014',
    director: 'Wes Anderson',
    poster: 'https://image.tmdb.org/t/p/w780/eWdyYQreja6JGCzqHWXpWHDrrPo.jpg',
    accent: '#c88394',
  },
  {
    id: 'interstellar',
    title: 'Interstellar',
    year: '2014',
    director: 'Christopher Nolan',
    poster: 'https://image.tmdb.org/t/p/w780/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    accent: '#819297',
  },
  {
    id: 'in-the-mood',
    title: 'In the Mood for Love',
    year: '2000',
    director: 'Wong Kar-wai',
    poster: 'https://image.tmdb.org/t/p/w780/iYypPT4bhqXfq1b6EnmxvRt6b2Y.jpg',
    accent: '#a42e32',
  },
  {
    id: 'perfect-days',
    title: 'Perfect Days',
    year: '2023',
    director: 'Wim Wenders',
    poster: 'https://image.tmdb.org/t/p/w780/tvUHVSTJV9ITON3oyHaWp7oaAc8.jpg',
    accent: '#65a5c3',
  },
  {
    id: 'fallen-angels',
    title: 'Fallen Angels',
    year: '1995',
    director: 'Wong Kar-wai',
    poster: 'https://image.tmdb.org/t/p/w780/yyM9BPdwttK5LKZSLvHae7QPKo1.jpg',
    accent: '#438475',
  },
  {
    id: 'paris-texas',
    title: 'Paris, Texas',
    year: '1984',
    director: 'Wim Wenders',
    poster: 'https://image.tmdb.org/t/p/w780/sP27Qm4THyRZyHjHYMfIDtJP6YE.jpg',
    accent: '#b4523f',
  },
  {
    id: 'there-will-be-blood',
    title: 'There Will Be Blood',
    year: '2007',
    director: 'Paul Thomas Anderson',
    poster: 'https://image.tmdb.org/t/p/w780/fa0RDkAlCec0STeMNAhPaF89q6U.jpg',
    accent: '#a28b68',
  },
];
