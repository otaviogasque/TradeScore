'use client';

import { User } from '@/types';
import { canViewModule } from '@/lib/utils/permissions';
import {
    Users,
    CreditCard,
    UserCog,
    ChevronLeft,
    ChevronRight,
    LayoutDashboard,
    DollarSign,
    Calendar,
    ClipboardList,
    TrendingUp,
    LogOut,
    Settings,
    Megaphone,
    FileCheck,
    FastForward,
} from 'lucide-react';


interface SidebarProps {
    currentUser: User;
    currentPage: string;
    onNavigate: (page: string) => void;
    isCollapsed: boolean;
    onToggleCollapse: () => void;
    onLogout: () => void;
}

// 200×35 (era 148×26). A proporção do viewBox é 1251/218 ≈ 5.74, então 200 de
// largura pede 35 de altura — esticar um dos eixos deformaria a marca.
// Cabe folgado: a sidebar tem 316px e o contêiner reserva 16px de padding de cada
// lado, sobrando 284px.
const LogoFull = () => (
    <svg width="200" height="35" viewBox="0 0 1251 218" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M676.276 64.9946C676.67 65.7525 680.738 66.5472 682.082 67.1523C687.173 69.4568 689.959 73.4423 691.765 78.5219C692.215 79.7933 691.968 80.9547 693.244 82H694.039C696.492 80.8753 696.406 77.6233 697.688 75.1294C699.297 71.9997 701.848 69.3773 704.949 67.6841C707.377 66.3638 709.923 66.1926 712 64.585V63.7904C711.051 61.3942 708.123 61.6204 705.867 60.5751C701.547 58.5701 698.391 54.6458 696.646 50.3242C695.993 48.6921 696.418 46.0881 694.218 46.0025C691.58 45.9047 692.122 48.6921 691.327 50.6053C689.651 54.6458 686.717 58.3012 682.748 60.3C680.596 61.382 674.642 61.816 676.282 64.9823L676.276 64.9946Z" fill="white" />
        <path d="M702.681 124.122C693.824 120.113 683.585 117.598 671.97 116.577L659.772 115.481C652.508 114.902 647.283 112.928 644.091 109.573C640.893 106.217 639.3 102.351 639.3 97.9737C639.3 94.3316 640.168 91.0132 641.915 88.0185C643.657 85.0301 646.31 82.6954 649.867 81.0207C653.425 79.3459 657.82 78.5054 663.045 78.5054C668.561 78.5054 673.185 78.9537 677.096 80.4603C677.697 80.6907 678.18 80.865 678.626 80.9709C678.323 79.956 678.137 79.2338 677.796 78.2626C676.079 73.3691 673.426 69.5339 668.592 67.3113C667.315 66.726 663.447 65.9603 663.076 65.2318C661.52 62.1812 667.179 61.764 669.224 60.7243C672.999 58.8005 675.317 55.7249 677.158 51.9458C677.635 50.9621 677.938 49.1629 678.248 48.0858C673.228 48.0858 672.546 47.8928 663.045 48.0858C651.262 48.3224 640.824 50.0905 632.116 54.1C623.402 58.1157 616.615 63.8372 611.749 71.2772C606.884 78.7171 604.454 87.6139 604.454 97.9675C604.454 112.119 609.171 123.456 618.611 131.992C628.05 140.528 640.682 145.521 656.512 146.978L668.493 147.855C678.217 148.733 685.265 150.663 689.622 153.652C693.979 156.64 696.155 160.693 696.155 165.792C696.155 169.876 694.989 173.487 692.671 176.625C690.347 179.763 686.932 182.204 682.432 183.953C677.926 185.703 672.342 186.58 665.66 186.58C658.253 186.58 652.229 185.522 647.58 183.411C642.932 181.301 639.479 178.487 637.23 174.988C634.98 171.489 633.852 167.697 633.852 163.613H599C599 173.973 601.578 183.125 606.735 191.069C611.886 199.02 619.404 205.326 629.278 209.996C639.151 214.659 651.274 217 665.654 217C679.159 217 690.775 214.883 700.506 210.656C710.23 206.428 717.749 200.445 723.048 192.713C728.347 184.987 731 176.015 731 165.798C731 155.582 728.496 147.457 723.488 140.528C718.474 133.598 711.544 128.132 702.687 124.116L702.681 124.122Z" fill="white" />
        <path d="M0 66.0298H50.1455V210H66.8545V66.0298H117V51H0V66.0298Z" fill="white" />
        <path d="M156.08 105.135C151.131 110.493 147.859 117.818 146.188 127.04V94.3131H133V210H149.492V146.145C149.492 133.606 152.789 124.097 159.383 117.606C165.977 111.122 175.58 107.873 188.187 107.873H195V93H191.265C175.286 93 163.562 97.045 156.086 105.135H156.08Z" fill="white" />
        <path d="M279.245 97.409C272.073 94.4739 262.626 93 250.891 93C247.558 93 244.115 93.0376 240.572 93.1066C237.023 93.1819 233.579 93.3638 230.253 93.6585C226.921 93.9533 223.662 94.2481 220.478 94.5428V109.087C223.52 108.792 227.032 108.535 231.014 108.316C234.995 108.096 239.193 107.914 243.614 107.764C248.028 107.619 252.412 107.544 256.758 107.544C266.175 107.544 273.124 109.858 277.619 114.487C282.107 119.115 284.352 125.763 284.352 134.431V139.944H252.195C242.637 139.944 234.488 141.374 227.749 144.24C221.016 147.106 215.872 151.258 212.323 156.695C208.774 162.133 207 168.743 207 176.533C207 184.322 208.7 191.227 212.107 196.809C215.507 202.397 220.324 206.656 226.556 209.591C232.782 212.526 239.954 214 248.065 214C256.177 214 262.984 212.532 268.926 209.591C274.861 206.656 279.572 202.284 283.047 196.477C284.673 193.767 285.965 190.732 286.961 187.389V210.908H300V135.974C300 125.688 298.331 117.428 295.004 111.182C291.672 104.935 286.423 100.344 279.251 97.409H279.245ZM278.917 187.659C275.585 192.438 271.455 195.812 266.533 197.8C261.606 199.782 256.462 200.773 251.107 200.773C242.414 200.773 235.533 198.609 230.469 194.269C225.4 189.935 222.865 184.097 222.865 176.746C222.865 169.396 225.288 163.707 230.142 159.223C234.995 154.745 241.982 152.5 251.107 152.5H284.352V167.928C284.061 176.301 282.25 182.88 278.923 187.653L278.917 187.659Z" fill="white" />
        <path d="M427.663 115.481C423.152 107.552 417.195 101.48 409.78 97.2636C402.365 93.0477 393.79 90.9366 384.049 90.9366C375.473 90.9366 367.73 92.5758 360.824 95.848C353.918 99.1201 348.029 103.56 343.158 109.16C338.288 114.761 334.546 121.162 331.928 128.359C329.309 135.561 328 143.086 328 150.941V153.996C328 162.142 329.34 169.816 332.033 177.013C334.72 184.215 338.573 190.617 343.587 196.217C348.6 201.818 354.563 206.183 361.469 209.306C368.375 212.435 376.038 214 384.471 214C393.921 214 402.458 211.963 410.09 207.89C417.722 203.817 423.896 197.67 428.624 189.456C429.468 187.99 430.213 186.444 430.914 184.855V210.293H444V51H427.644V115.475L427.663 115.481ZM428.314 157.044C428.314 165.482 426.496 172.94 422.866 179.409C419.23 185.885 414.254 190.865 407.931 194.355C401.608 197.844 394.522 199.589 386.673 199.589C378.241 199.589 370.826 197.589 364.435 193.591C358.038 189.592 353.092 184.029 349.605 176.901C346.118 169.773 344.375 161.627 344.375 152.462C344.375 143.298 346.081 135.586 349.5 128.458C352.913 121.33 357.783 115.692 364.112 111.551C370.435 107.403 377.881 105.329 386.462 105.329C394.454 105.329 401.615 107.074 407.937 110.563C414.26 114.053 419.236 118.89 422.872 125.074C426.502 131.258 428.32 138.423 428.32 146.564V157.038L428.314 157.044Z" fill="white" />
        <path d="M559.585 99.068C551.486 93.6935 541.374 91 529.263 91C519.775 91 511.489 92.7129 504.418 96.1263C497.334 99.5459 491.46 104.089 486.793 109.755C482.121 115.427 478.657 121.826 476.395 128.944C474.134 136.069 473 143.337 473 150.753V153.806C473 161.366 474.128 168.714 476.395 175.832C478.657 182.957 482.121 189.393 486.793 195.133C491.46 200.88 497.447 205.46 504.748 208.874C512.043 212.287 520.653 214 530.584 214C539.779 214 547.953 212.473 555.105 209.42C562.257 206.366 568.17 202.041 572.842 196.443C577.515 190.845 580.574 184.198 582.038 176.484H566.712C565.248 182.74 561.385 188.151 555.105 192.731C548.825 197.312 540.658 199.602 530.584 199.602C521.096 199.602 513.252 197.498 507.047 193.278C500.842 189.064 496.244 183.354 493.254 176.155C490.587 169.744 489.117 162.731 488.824 155.11H584V146.601C584 137.006 581.957 128.032 577.87 119.666C573.783 111.307 567.69 104.436 559.591 99.0556L559.585 99.068ZM493.248 128.51C496.238 121.534 500.724 115.936 506.711 111.716C512.691 107.502 520.211 105.392 529.263 105.392C538.315 105.392 545.062 107.248 550.831 110.953C556.594 114.658 560.974 119.753 563.971 126.22C566.201 131.048 567.603 136.466 568.17 142.468H489.435C490.145 137.459 491.41 132.805 493.254 128.51H493.248Z" fill="white" />
        <path d="M804.18 217.18C793.767 217.18 784.673 215.493 776.9 212.12C769.273 208.6 762.893 203.907 757.76 198.04C752.627 192.173 748.813 185.573 746.32 178.24C743.827 170.76 742.58 163.06 742.58 155.14V150.96C742.58 142.747 743.9 134.9 746.54 127.42C749.18 119.793 753.067 113.047 758.2 107.18C763.333 101.313 769.713 96.6933 777.34 93.32C785.113 89.9467 793.987 88.26 803.96 88.26C814.813 88.26 824.42 90.3867 832.78 94.64C841.14 98.7467 847.813 104.54 852.8 112.02C857.787 119.5 860.573 128.08 861.16 137.76H826.62C826.033 132.333 823.833 127.787 820.02 124.12C816.353 120.307 811 118.4 803.96 118.4C798.093 118.4 793.18 119.867 789.22 122.8C785.407 125.733 782.547 129.767 780.64 134.9C778.733 140.033 777.78 146.12 777.78 153.16C777.78 159.613 778.66 165.48 780.42 170.76C782.18 175.893 784.967 179.927 788.78 182.86C792.74 185.647 797.873 187.04 804.18 187.04C808.873 187.04 812.833 186.233 816.06 184.62C819.433 182.86 822.073 180.513 823.98 177.58C826.033 174.5 827.28 170.98 827.72 167.02H862.04C861.6 176.993 858.813 185.793 853.68 193.42C848.547 200.9 841.727 206.767 833.22 211.02C824.713 215.127 815.033 217.18 804.18 217.18ZM943.292 217.18C932.732 217.18 923.346 215.567 915.132 212.34C906.919 208.967 899.952 204.42 894.232 198.7C888.659 192.98 884.406 186.453 881.472 179.12C878.539 171.64 877.072 163.793 877.072 155.58V150.52C877.072 142.16 878.539 134.24 881.472 126.76C884.552 119.133 888.952 112.46 894.672 106.74C900.539 101.02 907.579 96.5467 915.792 93.32C924.006 89.9467 933.172 88.26 943.292 88.26C953.706 88.26 962.946 89.9467 971.012 93.32C979.226 96.5467 986.192 101.02 991.912 106.74C997.632 112.46 1002.03 119.133 1005.11 126.76C1008.19 134.24 1009.73 142.16 1009.73 150.52V155.58C1009.73 163.793 1008.27 171.64 1005.33 179.12C1002.4 186.453 998.072 192.98 992.352 198.7C986.779 204.42 979.886 208.967 971.672 212.34C963.459 215.567 953.999 217.18 943.292 217.18ZM943.292 187.48C950.186 187.48 955.906 186.013 960.452 183.08C964.999 180.147 968.446 176.04 970.792 170.76C973.286 165.48 974.532 159.613 974.532 153.16C974.532 146.267 973.286 140.253 970.792 135.12C968.299 129.84 964.706 125.66 960.012 122.58C955.466 119.5 949.892 117.96 943.292 117.96C936.839 117.96 931.266 119.5 926.572 122.58C921.879 125.66 918.286 129.84 915.792 135.12C913.446 140.253 912.272 146.267 912.272 153.16C912.272 159.613 913.446 165.48 915.792 170.76C918.139 176.04 921.659 180.147 926.352 183.08C931.046 186.013 936.692 187.48 943.292 187.48ZM1034.3 213V92.44H1062.24V144.14H1061.58C1061.58 127.127 1065.17 114 1072.36 104.76C1079.69 95.52 1090.25 90.9 1104.04 90.9H1108.66V121.26H1099.86C1090.18 121.26 1082.7 123.9 1077.42 129.18C1072.14 134.313 1069.5 141.793 1069.5 151.62V213H1034.3ZM1181.47 217.18C1171.2 217.18 1162.11 215.42 1154.19 211.9C1146.42 208.38 1139.89 203.687 1134.61 197.82C1129.48 191.807 1125.52 185.133 1122.73 177.8C1120.09 170.32 1118.77 162.693 1118.77 154.92V150.52C1118.77 142.453 1120.09 134.753 1122.73 127.42C1125.52 119.94 1129.48 113.267 1134.61 107.4C1139.74 101.533 1146.12 96.9133 1153.75 93.54C1161.52 90.02 1170.32 88.26 1180.15 88.26C1193.06 88.26 1203.91 91.1933 1212.71 97.06C1221.66 102.78 1228.48 110.333 1233.17 119.72C1237.86 128.96 1240.21 139.08 1240.21 150.08V161.96H1133.51V141.94H1218.87L1207.43 151.18C1207.43 143.993 1206.4 137.833 1204.35 132.7C1202.3 127.567 1199.22 123.68 1195.11 121.04C1191.15 118.253 1186.16 116.86 1180.15 116.86C1173.99 116.86 1168.78 118.253 1164.53 121.04C1160.28 123.827 1157.05 127.933 1154.85 133.36C1152.65 138.64 1151.55 145.167 1151.55 152.94C1151.55 160.127 1152.58 166.433 1154.63 171.86C1156.68 177.14 1159.91 181.247 1164.31 184.18C1168.71 187.113 1174.43 188.58 1181.47 188.58C1187.92 188.58 1193.2 187.333 1197.31 184.84C1201.42 182.347 1204.2 179.267 1205.67 175.6H1238.01C1236.25 183.667 1232.8 190.853 1227.67 197.16C1222.54 203.467 1216.08 208.38 1208.31 211.9C1200.54 215.42 1191.59 217.18 1181.47 217.18Z" fill="white" />
    </svg>
);

const LogoStar = () => (
    <svg width="28" height="28" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M0.275752 18.9946C0.670222 19.7525 4.73816 20.5472 6.08182 21.1523C11.173 23.4568 13.959 27.4423 15.7649 32.5219C16.2148 33.7933 15.9682 34.9547 17.2441 36H18.0392C20.4924 34.8753 20.4061 31.6233 21.6881 29.1294C23.2968 25.9997 25.8485 23.3773 28.9488 21.6841C31.3773 20.3638 33.9229 20.1926 36 18.585V17.7904C35.0508 15.3942 32.1231 15.6204 29.8672 14.5751C25.5466 12.5701 22.3907 8.64582 20.6464 4.32416C19.9931 2.69208 20.4184 0.0880825 18.218 0.00250512C15.58 -0.0952975 16.1223 2.69208 15.3272 4.60534C13.6507 8.64581 10.7169 12.3012 6.74754 14.3C4.59644 15.382 -1.3576 15.816 0.281921 18.9823L0.275752 18.9946Z" fill="white" />
    </svg>
);

export function Sidebar({ currentUser, currentPage, onNavigate, isCollapsed, onToggleCollapse, onLogout }: SidebarProps) {
    const menuItems = [
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5 flex-shrink-0" />, module: 'customers' },
        { id: 'customers', label: 'Inadimplentes', icon: <Users className="w-5 h-5 flex-shrink-0" />, module: 'customers' },
        // Alunos em dia ou com renegociação em aberto, para adiantar parcelas.
        // Mesma permissão de Inadimplentes: é a mesma tela, em outro recorte.
        { id: 'antecipacao', label: 'Antecipação', icon: <FastForward className="w-5 h-5 flex-shrink-0" />, module: 'customers' },
        { id: 'negotiations', label: 'Gestão de Negociações', icon: <DollarSign className="w-5 h-5 flex-shrink-0" />, module: 'negotiations' },
        { id: 'payments', label: 'Pagamentos', icon: <Calendar className="w-5 h-5 flex-shrink-0" />, module: 'negotiations' },
        { id: 'commissions', label: 'Comissões', icon: <TrendingUp className="w-5 h-5 flex-shrink-0" />, module: 'negotiations' },
        // A tela /receipts existia desde sempre e não tinha entrada no menu nem
        // nenhum botão que levasse até ela — só era alcançável digitando a URL.
        // Resultado: ninguém tinha visão da fila de comprovantes pendentes, e a
        // validação só acontecia por acaso, ao abrir a negociação certa por outro
        // caminho. Adicionada em 14/08/2026.
        { id: 'receipts', label: 'Comprovantes', icon: <FileCheck className="w-5 h-5 flex-shrink-0" />, module: 'receipts' },
        { id: 'payment-methods', label: 'Formas de Pagamento', icon: <CreditCard className="w-5 h-5 flex-shrink-0" />, module: 'payment_methods' },
        { id: 'campaigns', label: 'Campanhas', icon: <Megaphone className="w-5 h-5 flex-shrink-0" />, module: 'campaigns' },
        { id: 'users', label: 'Usuários', icon: <UserCog className="w-5 h-5 flex-shrink-0" />, module: 'users' },
        { id: 'audit', label: 'Auditoria', icon: <ClipboardList className="w-5 h-5 flex-shrink-0" />, module: 'audit' },
        { id: 'settings', label: 'Configurações', icon: <Settings className="w-5 h-5 flex-shrink-0" />, module: 'settings' },
    ];

    const visibleMenuItems = menuItems.filter(item =>
        canViewModule(currentUser.role, item.module as any)
    );

    // Fundo #050505 (token set "05 — Menu Lateral"). Antes era `bg-black` (#000000),
    // que não é a cor do design system.
    // Larguras do design system: 316px expandido / 113px recolhido. Os itens têm
    // largura fixa (239px / 40px) e são centralizados, em vez de esticarem até as
    // bordas — a folga lateral resultante é o respiro do spec.
    return (
        <div className={`bg-[var(--ts-sidebar)] text-white flex flex-col h-full transition-all duration-300 ${isCollapsed ? 'w-[113px]' : 'w-[316px]'}`}>
            {/* Logo */}
            {/* Sem borda inferior: o token set "05 — Menu Lateral" não prevê divisor
                aqui, e num fundo #050505 uma linha branca a 10% só polui. */}
            <div className="flex items-center justify-center px-4 py-5">
                {isCollapsed ? <LogoStar /> : <LogoFull />}
            </div>

            {/* Nav items */}
            <nav className="flex-1 overflow-y-auto scrollbar-hide pt-[16px] pb-[12px]">
                {/* Texto de navegação: Montserrat Regular 16px (text-body-lg), branco —
                    regra explícita de "02 — Tipografia". Era 14px.
                    ATENÇÃO: a 16px o label mais longo ("Gestão de Negociações") mede
                    ~185px e sobram ~187px dentro do item de 239px (24px de padding +
                    20px de ícone + 8px de gap). É folga de milímetros: se o Figma
                    mudar o padding do item, quebra. Ver nota no topo do componente.
                    ATENÇÃO 2: o design system ("05 — Menu Lateral") especifica o item padrão com
                    texto e ícone a 40% de opacidade, e só o ativo a 100%. NÃO aplicado, por
                    decisão de 14/08/2026: branco a 40% sobre #050505 dá 3.71:1, e o mínimo do
                    WCAG AA para texto normal é 4.5:1 — os 16px Regular daqui não se qualificam
                    como "texto grande" (que exigiria 18.66px em negrito ou 24px). Seria trocar
                    conformidade de acessibilidade por fidelidade visual num menu de navegação
                    usado o dia inteiro. Reabrir só se o design system subir esse patamar. */}
                {visibleMenuItems.map(item => (
                    <button
                        key={item.id}
                        onClick={() => onNavigate(item.id)}
                        className={`mx-auto flex items-center gap-2 h-[44px] rounded-sm mb-1 transition text-white text-left ${isCollapsed ? 'w-10 justify-center' : 'w-[239px] px-3'
                            } ${currentPage === item.id
                                ? 'bg-[var(--ts-sidebar-item-active)]'
                                : 'hover:bg-[var(--ts-sidebar-item-hover)]'
                            }`}
                        title={isCollapsed ? item.label : ''}
                    >
                        {item.icon}
                        {/* whitespace-nowrap: nos 239px do item o label mais longo
                            ("Gestão de Negociações") cabe numa linha só, então a altura
                            fixa de 44px do spec é respeitada sem quebra. */}
                        {!isCollapsed && <span className="text-body-lg whitespace-nowrap">{item.label}</span>}
                    </button>
                ))}
            </nav>

            {/* Bottom actions */}
            {/* Sem borda superior, mesmo motivo do topo. A separação do bloco de
                ações já vem do espaçamento e do fim da lista. */}
            <div className="py-3 flex flex-col gap-1">
                {/* Logout */}
                <button
                    onClick={onLogout}
                    className={`mx-auto flex items-center gap-2 h-[44px] rounded-sm transition text-white hover:bg-[var(--ts-sidebar-item-hover)] ${isCollapsed ? 'w-10 justify-center' : 'w-[239px] px-3'}`}
                    title="Sair"
                >
                    <LogOut className="w-5 h-5 flex-shrink-0" />
                    {!isCollapsed && <span className="text-body-lg">Sair</span>}
                </button>

                {/* Collapse toggle — desktop only */}
                <button
                    onClick={onToggleCollapse}
                    className={`hidden lg:flex mx-auto items-center justify-center h-[44px] text-white hover:bg-[var(--ts-sidebar-item-hover)] rounded-sm transition ${isCollapsed ? 'w-10' : 'w-[239px]'}`}
                    title={isCollapsed ? 'Expandir menu' : 'Recolher menu'}
                >
                    {isCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
                </button>
            </div>
        </div>
    );
}
