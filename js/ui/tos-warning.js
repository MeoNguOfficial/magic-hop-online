// ============================================================
//  tos-warning.js — Hiển thị thông báo điều khoản dịch vụ
// ============================================================

(function () {
    // Tăng số này khi nội dung terms.html thay đổi để người chơi đồng ý lại
    const TOS_VERSION = '2';

    function showTOSModal() {
        if (typeof window.showCyberModal === 'function') {
            // Xác định ngôn ngữ hiện tại
            let currentLang = 'vi';
            if (typeof activeLang !== 'undefined') {
                currentLang = activeLang;
            } else {
                // Fallback nếu không có activeLang
                const userLang = localStorage.getItem('selectedLanguage') || 'auto';
                if (userLang === 'auto' || !userLang) {
                    currentLang = (navigator.language || navigator.userLanguage).startsWith('vi') ? 'vi' : 'en';
                } else {
                    currentLang = userLang === 'vi' ? 'vi' : 'en';
                }
            }

            const dict = {
                vi: {
                    title: "TRƯỚC KHI CHƠI",
                    message: "Chào mừng đến với Magic Hop Online! Bằng việc chơi game này, bạn đồng ý với <a href='terms.html' onclick=\"event.preventDefault(); window.openInGameViewer('terms.html', 'ĐIỀU KHOẢN & QUYỀN RIÊNG TƯ');\" class='text-cyan-400 hover:underline font-bold cursor-pointer'>Điều khoản dịch vụ và Chính sách quyền riêng tư</a> của chúng tôi.",
                    confirm: "ĐỒNG Ý VÀ CHƠI"
                },
                en: {
                    title: "BEFORE YOU PLAY",
                    message: "Welcome to Magic Hop Online! By playing this game, you agree to our <a href='terms.html' onclick=\"event.preventDefault(); window.openInGameViewer('terms.html', 'TERMS & PRIVACY');\" class='text-cyan-400 hover:underline font-bold cursor-pointer'>Terms of Service and Privacy Policy</a>.",
                    confirm: "AGREE AND PLAY"
                }
            };

            const t = dict[currentLang] || dict['en'];

            window.showCyberModal({
                title: t.title,
                message: `<div class="text-center p-2"><p class="text-xs text-gray-300 leading-relaxed font-orbitron">${t.message}</p></div>`,
                type: 'alert',
                confirmText: t.confirm,
                onConfirm: () => {
                    localStorage.setItem('tos_accepted', TOS_VERSION);
                }
            });
        } else {
            // Nếu vì lý do nào đó showCyberModal chưa nạp, thử lại sau 100ms
            setTimeout(showTOSModal, 100);
        }
    }

    // Đợi trang tải xong rồi hiển thị
    document.addEventListener('DOMContentLoaded', () => {
        // Kiểm tra xem đã đồng ý điều khoản chưa
        const tosAccepted = localStorage.getItem('tos_accepted') === TOS_VERSION;
        if (!tosAccepted) {
            // Trì hoãn hiển thị 600ms để đảm bảo UI/intro ổn định
            setTimeout(showTOSModal, 600);
        }
    });
})();
