<?php
/**
 * Register modules after plugin dependencies have loaded.
 *
 * @package MixMax\BoxBuilder
 */

namespace MixMax\BoxBuilder;

defined( 'ABSPATH' ) || exit;

/** Coordinate dependency checks and module registration. */
final class Plugin {
	/** Register modules in dependency order. */
	public function register() {
		if ( ! Requirements::is_met() ) {
			( new Requirements() )->register();
			return;
		}

		$modules = array(
			Installer::class,
			Settings\Settings::class,
			Campaigns\Post_Type::class,
			Campaigns\Fbt_Index::class,
			Rest\Rest::class,
			Assets::class,
			Admin\Menu::class,
			Admin\Admin_Assets::class,
			Cart\Container_Products::class,
			Cart\Add_To_Cart::class,
			Cart\Cart_Lines::class,
			Cart\Order_Boxes::class,
			Cart\Order_Downloads::class,
			Cart\Order_Display::class,
			Compatibility\Compatibility::class,
			Storefront\Storefront::class,
			Storefront\Product_Page::class,
			Storefront\Quiz_Result::class,
			Storefront\Preview::class,
			Analytics\Collector::class,
			Analytics\Rollup::class,
			Analytics\Privacy::class,
		);

		foreach ( $modules as $module ) {
			( new $module() )->register();
		}
	}
}
