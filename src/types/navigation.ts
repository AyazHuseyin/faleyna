export type RootStackParamList = {
  AuthGate: undefined;
  Login: undefined;
  Register: undefined;
  Home: undefined;
  ForgotPassword: undefined;
  ResetPassword: {
    email: string;
    resetToken: string;
  };
  VerifyResetCode: {
    email: string;
  };
  Balance: undefined;
  Profile: undefined;
  ChooseFortuneType: undefined;
  StarMap: {
    advisorId: string | number;
    advisorPrice: number;
  };
  SolarReturn: {
    advisorId: string | number;
    advisorPrice: number;
  };
  TarotCardSelection: {
    advisorId: string | number;
    advisorPrice: number;
  };
  Transit: {
    advisorId: string | number;
    advisorPrice: number;
  };
  HistoryDetail: { fortuneId: string | number; onGoBack?: () => void };
  Advisors: undefined;
  FortuneHistory: undefined;
  PurchaseHistory: undefined;
  Init: undefined;
  CoffeeUpload: {
    advisorId: string | number;
    advisorName: string;
    advisorPrice: number;
    isFreeToday?: boolean | undefined;
  };
  Commentator: {
    fortuneName: string;
  };
  Dream: {
    advisorId: string | number;
    advisorPrice: number;
  };
  Compatibility: {
    advisorId: string | number;
    advisorPrice: number;
  };
  PalmUpload: {
    advisorId: string | number;
    advisorName: string;
    advisorPrice: number;
  };
  KatinaSelection: {
    advisorId: string | number;
    advisorPrice: number;
  };
  IskambilSelection: {
    advisorId: string | number;
    advisorPrice: number;
  };
  AngelSelection: {
    advisorId: string | number;
    advisorPrice: number;
  };
  Numerology: {
    advisorId: string | number;
    advisorPrice: number;
  };
  CareerAstro: {
    advisorId: string | number;
    advisorPrice: number;
  };
  LunarAstro: {
    advisorId: string | number;
    advisorPrice: number;
  };
  KarmicAstro: {
    advisorId: string | number;
    advisorPrice: number;
  };
  LiveSky: undefined;
  AstrologyCalendar: undefined;
  RisingCalc: undefined;
  DreamDictionary: undefined;
  Pendulum: undefined;
  MiniCompatibility: undefined;
  Confession: undefined;
};
