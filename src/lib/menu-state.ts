/**
 * Side menu preferences live on <html> so CSS can lay the page out before React loads:
 * data-menu is "open" or "slim"; data-menu-closed lists the folded groups.
 * Until someone chooses, wide and touch screens start open and smaller laptops start slim.
 */
export const MENU_SCRIPT = `(function(){var d=document.documentElement.dataset,m,c;try{m=localStorage.getItem("menu");c=localStorage.getItem("menu-closed")}catch(e){}d.menu=m==="open"||m==="slim"?m:matchMedia("(min-width:1280px),(hover:none)").matches?"open":"slim";if(c)d.menuClosed=c})()`;
