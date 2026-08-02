export const SITE = {
  title: 'hong.dev',
  tagline: 'Notes on Rust, systems, and building things.',
  description:
    'A slow-cooked tech blog. Deep dives on Rust, distributed systems, LLM engineering, and mobile.',
  author: '홍길동',
  authorHandle: '@hong',
  email: 'mpole.platform@gmail.com',
  url: 'https://hellotect2022.github.io/my-tech-blog',
  locale: 'ko-KR',
  navigation: [
    { label: 'Blog', href: '/blog' },
    { label: 'Tags', href: '/tags' },
    { label: 'About', href: '/about' },
  ],
  social: [
    { label: 'GitHub', href: 'https://github.com/hellotect2022', icon: 'github' },
    { label: 'RSS', href: '/rss.xml', icon: 'rss' },
  ],
} as const;
