import config from '../../nav-config';

export const pages = config
  .filter((item) => !item.hidden)
  .map((item) => ({
    ...item,
    title:
      (
        {
          '/home': 'Genel bakış',
          '/purchases': 'Alışlar',
          '/tanks': 'Tanklar',
          '/fish/categories': 'Balık kategorileri',
        } as Record<string, string>
      )[item.path] || item.title,
  }));
export const groups = [
  { title: 'Satış ve alış', paths: ['/sales', '/purchases', '/customers', '/suppliers'] },
  { title: 'Finans', paths: ['/collections', '/expenses', '/cash', '/reports'] },
  {
    title: 'Üretim ve stok',
    paths: ['/production-tasks', '/layout', '/tanks', '/tank-stocks', '/breeding-pairs', '/fry-batches'],
  },
  { title: 'Yönetim', paths: ['/fish/categories', '/fish/species', '/expense-categories', '/users'] },
];
export const drawerWidth = 232;
