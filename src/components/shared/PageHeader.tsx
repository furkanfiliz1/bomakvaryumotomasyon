import { Typography } from '@mui/material';
import React from 'react';

export interface PageHeaderProps {
  title: string;
  subtitle: string;
  rightContent?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, rightContent }) => (
  <div className="bom-heading">
    <div>
      <Typography variant="h4" component="h1">
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {subtitle}
      </Typography>
    </div>
    {rightContent && <div className="bom-actions">{rightContent}</div>}
  </div>
);
