import { Card, useTheme } from '@mui/material';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import ReceiptIcon from '@mui/icons-material/Receipt';
import InventoryIcon from '@mui/icons-material/Inventory';
import WarningIcon from '@mui/icons-material/Warning';

interface StatCardProps {
  title: string;
  onClick?: () => void;
  value: string | number;
  subtitle?: string;
  icon?: 'revenue' | 'expense' | 'profit' | 'cash' | 'sales' | 'purchases' | 'stock' | 'warning';
  color?: 'primary' | 'success' | 'error' | 'warning' | 'info';
  trend?: {
    value: number;
    isPositive: boolean;
  };
}

export const StatCard = ({ title, value, subtitle, icon, color = 'primary', trend, onClick }: StatCardProps) => {
  const theme = useTheme();

  const getIcon = () => {
    switch (icon) {
      case 'revenue':
        return <TrendingUpIcon sx={{ fontSize: 22 }} />;
      case 'expense':
        return <TrendingDownIcon sx={{ fontSize: 22 }} />;
      case 'profit':
        return <AttachMoneyIcon sx={{ fontSize: 22 }} />;
      case 'cash':
        return <AccountBalanceWalletIcon sx={{ fontSize: 22 }} />;
      case 'sales':
        return <ShoppingCartIcon sx={{ fontSize: 22 }} />;
      case 'purchases':
        return <ReceiptIcon sx={{ fontSize: 22 }} />;
      case 'stock':
        return <InventoryIcon sx={{ fontSize: 22 }} />;
      case 'warning':
        return <WarningIcon sx={{ fontSize: 22 }} />;
      default:
        return null;
    }
  };

  const getColorValue = () => {
    switch (color) {
      case 'success':
        return '#0078ad';
      case 'error':
        return '#c5561c';
      case 'warning':
        return theme.palette.warning.main;
      case 'info':
        return '#7353b7';
      default:
        return theme.palette.primary.main;
    }
  };

  return (
    <Card className="bom-metric" component={onClick ? 'button' : 'div'} onClick={onClick}>
      <span>
        <i style={{ color: getColorValue(), background: getColorValue() + '15' }}>{getIcon()}</i>
        {title}
        {onClick && <span aria-hidden>↗</span>}
      </span>
      <strong>{value}</strong>
      <small>
        {subtitle}
        {trend && ' · %' + Math.abs(trend.value).toLocaleString('tr-TR')}
      </small>
    </Card>
  );
};
