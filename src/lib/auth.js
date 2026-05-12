import { config } from './config.js';

const SESSION_KEY = 'onni_financial_session';

export const isFinancialUnlocked = () => sessionStorage.getItem(SESSION_KEY) === '1';

export const unlockFinancial = (username, password) => {
  const validUser = username.trim() === config.financialUsername;
  const validPassword = password === config.financialPassword && config.financialPassword.length > 0;

  if (validUser && validPassword) {
    sessionStorage.setItem(SESSION_KEY, '1');
    return true;
  }

  return false;
};

export const lockFinancial = () => {
  sessionStorage.removeItem(SESSION_KEY);
};
