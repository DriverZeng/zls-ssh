import React from 'react';
import * as Icons from 'react-icons/vsc';

interface IconProps {
  name: string;
  size?: number;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({
  name,
  size = 20,
  className = '',
}) => {
  const IconComponent = (Icons as any)[name] || Icons.VscQuestion;

  return <IconComponent size={size} className={className} />;
};
