<?php
/**
 * The page the box editor previews on when no real page shows the box: the box on a
 * page of the store, between the theme's own header and footer. A bare preview, for a
 * frame inside a page builder, shows the theme's styles and the box, nothing else.
 *
 * @package MixMax\BoxBuilder
 */

use MixMax\BoxBuilder\Storefront\Preview;
use MixMax\BoxBuilder\Storefront\Renderer;

defined( 'ABSPATH' ) || exit;

Preview::mark_printed();

$mmbb_framed = Preview::framed();

// A classic theme prints its own document head and site header.
if ( $mmbb_framed && ! wp_is_block_theme() ) {
	get_header();
	?>
	<main class="mmbb-preview-main is-framed">
		<?php echo Renderer::render( Preview::box_id() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Renderer::render() escapes everything it prints. ?>
	</main>
	<?php
	get_footer();
	return;
}

// A block theme's header and footer are template parts. Render them before wp_head() so their block styles load.
$mmbb_header = '';
$mmbb_footer = '';
if ( $mmbb_framed ) {
	ob_start();
	block_template_part( 'header' );
	$mmbb_header = (string) ob_get_clean();
	ob_start();
	block_template_part( 'footer' );
	$mmbb_footer = (string) ob_get_clean();
}
?>
<!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<?php wp_head(); ?>
</head>
<body <?php body_class( 'mmbb-preview-page' ); ?>>
<?php wp_body_open(); ?>
<?php if ( $mmbb_framed ) : ?>
<div class="wp-site-blocks">
	<?php echo $mmbb_header; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The theme's own rendered template part. ?>
	<main class="mmbb-preview-main is-framed wp-block-group">
		<?php echo Renderer::render( Preview::box_id() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Renderer::render() escapes everything it prints. ?>
	</main>
	<?php echo $mmbb_footer; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The theme's own rendered template part. ?>
</div>
<?php else : ?>
<main class="mmbb-preview-main">
	<?php echo Renderer::render( Preview::box_id() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Renderer::render() escapes everything it prints. ?>
</main>
<?php endif; ?>
<?php wp_footer(); ?>
</body>
</html>
