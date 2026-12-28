<?php
/**
 * 台灣示範商店的共用設定，由 scripts/build.sh 在打包時執行一次。店名、地址與商品在 shops/*.json，由 stock.php 佈置。
 */
define('WP_ADMIN', true);
require '/wordpress/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/admin.php';
wp_set_current_user(1);

// 網站
update_option('timezone_string', 'Asia/Taipei');
update_option('date_format', 'Y-m-d');
update_option('time_format', 'H:i');
update_option('blog_public', '0');

// WooCommerce：台灣、新台幣零小數、略過設定精靈
foreach ([
    'woocommerce_default_country' => 'TW',
    'woocommerce_currency' => 'TWD',
    'woocommerce_price_num_decimals' => '0',
    'woocommerce_currency_pos' => 'left',
    'woocommerce_allowed_countries' => 'specific',
    'woocommerce_specific_allowed_countries' => ['TW'],
    'woocommerce_coming_soon' => 'no',
    'woocommerce_enable_guest_checkout' => 'yes',
    'woocommerce_allow_tracking' => 'no',
    'woocommerce_show_marketplace_suggestions' => 'no',
    'woocommerce_task_list_hidden' => 'yes',
    'woocommerce_onboarding_profile' => ['skipped' => true, 'completed' => true],
] as $name => $value) {
    update_option($name, $value);
}
delete_transient('_wc_activation_redirect');

// 頁面：RY Tools 未註冊區塊結帳支援，因此用傳統短代碼版購物車與結帳
WC_Install::create_pages();
foreach (['cart' => ['購物車', '[woocommerce_cart]'], 'checkout' => ['結帳', '[woocommerce_checkout]']] as $key => [$title, $code]) {
    wp_update_post(['ID' => wc_get_page_id($key), 'post_title' => $title, 'post_content' => "<!-- wp:shortcode -->\n$code\n<!-- /wp:shortcode -->"]);
}
wp_update_post(['ID' => wc_get_page_id('shop'), 'post_title' => '商店']);
wp_update_post(['ID' => wc_get_page_id('myaccount'), 'post_title' => '我的帳號']);
update_option('show_on_front', 'page');
update_option('page_on_front', wc_get_page_id('shop'));

// 買家畫面不顯示管理員工具列
update_user_meta(1, 'show_admin_bar_front', 'false');

// 運送：本島宅配 100 元、滿 1000 免運；離島 200 元、滿 2000 免運。離島依郵遞區號判斷，要排在前面先比對
if (!WC_Shipping_Zones::get_zones()) {
    $offshore = [...range(209, 212), ...range(880, 885), ...range(890, 896), 929, 951, 952]; // 馬祖、澎湖、金門、小琉球、綠島、蘭嶼
    foreach ([
        ['離島', array_map(fn($code) => ["$code*", 'postcode'], $offshore), '離島宅配', '200', '離島滿兩千免運', '2000'],
        ['台灣本島', [], '宅配', '100', '滿千免運', '1000'],
    ] as $order => [$area, $places, $flat_title, $cost, $free_title, $min]) {
        $zone = new WC_Shipping_Zone();
        $zone->set_zone_name($area);
        $zone->set_zone_order($order);
        $zone->add_location('TW', 'country');
        foreach ($places as [$code, $type]) {
            $zone->add_location($code, $type);
        }
        $zone->save();
        $flat = $zone->add_shipping_method('flat_rate');
        update_option("woocommerce_flat_rate_{$flat}_settings", ['title' => $flat_title, 'tax_status' => 'none', 'cost' => $cost]);
        $free = $zone->add_shipping_method('free_shipping');
        update_option("woocommerce_free_shipping_{$free}_settings", ['title' => $free_title, 'requires' => 'min_amount', 'min_amount' => $min]);
    }
}

// 達免運門檻時只留免運，避免客人仍被預選付費宅配
update_option('woocommerce_enable_shipping_calc', 'no');
wp_mkdir_p(WPMU_PLUGIN_DIR);
file_put_contents(WPMU_PLUGIN_DIR . '/tw-shop.php', <<<'PHP'
<?php
/* Plugin Name: 台灣示範商店設定 */
add_filter('woocommerce_package_rates', function ($rates) {
    $free = array_filter($rates, fn($rate) => 'free_shipping' === $rate->get_method_id());
    return $free ?: $rates;
}, 100);
// 瀏覽器自動填入地址時沒有按鍵，WooCommerce 不會重算運費；郵遞區號一變就補算，離島運費才會對
add_action('wp_enqueue_scripts', function () {
    wp_add_inline_script('wc-checkout', "jQuery(document.body).on('change', '#billing_postcode, #shipping_postcode', () => jQuery(document.body).trigger('update_checkout'));");
}, 100);
// 所有商品列在同一頁
add_filter('loop_shop_per_page', fn() => 24, 100);
// 關掉換頁動畫：佈景主題的 @view-transition 會讓 Chrome 159 在送出訂單時整頁當掉
foreach (['wp_head', 'admin_head'] as $hook) {
    add_action($hook, function () { echo '<style>@view-transition{navigation:none}</style>'; }, 9999);
}
PHP);

copy('/tw-blueprints/stock.php', wp_mkdir_p(WPMU_PLUGIN_DIR . '/tw-shop') ? WPMU_PLUGIN_DIR . '/tw-shop/stock.php' : '') || throw new RuntimeException('stock.php 沒放進商店包');

// 付款：貨到付款可完整走完；RY Tools 綠界模組開啟，預設為測試模式（後台仍可改），不含任何金鑰
update_option('woocommerce_cod_settings', ['enabled' => 'yes', 'title' => '貨到付款', 'description' => '收到商品時再付款。', 'instructions' => '收到商品時再付款。', 'enable_for_methods' => [], 'enable_for_virtual' => 'yes']);
update_option('RY_WT_enabled_ecpay_gateway', 'yes');
update_option('RY_WT_ecpay_gateway_apiinfo', ['testmode' => 'yes']);

// 台灣填寫習慣：姓在前、郵遞區號與縣市在前、不顯示國家欄（皆為 RY Tools 內建選項）
update_option('RY_WT_last_name_first', 'yes');
update_option('RY_WT_address_zip_first', 'yes');
update_option('RY_WT_show_country_select', 'no');
update_option('woocommerce_checkout_privacy_policy_text', '這是示範商店，請勿填寫真實個人資料；關閉分頁後資料就會消失。');
update_option('woocommerce_registration_privacy_policy_text', '這是示範商店，請勿填寫真實個人資料。');

// 清掉預設內容
foreach (get_posts(['post_type' => ['post', 'page'], 'post_status' => 'any', 'numberposts' => -1]) as $post) {
    if (in_array($post->post_name, ['hello-world', 'sample-page'], true)) {
        wp_delete_post($post->ID, true);
    }
}

global $wp_rewrite;
$wp_rewrite->set_permalink_structure('/%postname%/');
flush_rewrite_rules();
WC_Cache_Helper::get_transient_version('shipping', true);
