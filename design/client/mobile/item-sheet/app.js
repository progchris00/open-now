let itemModal = document.getElementById("itemModal");
let itemSheet = itemModal.querySelector(".item-sheet");

let itemTitle = document.getElementById("itemTitle");
let itemDescription = document.getElementById("itemDescription");
let itemPrice = document.getElementById("itemPrice");
let itemQuantity = document.getElementById("itemQuantity");
let itemImage = document.getElementById("itemSheetImage");
let addToCartText = document.getElementById("addToCartText");

let quantityMinus = document.getElementById("quantityMinus");
let quantityPlus = document.getElementById("quantityPlus");
let addToCartButton = document.getElementById("addToCart");

let optionInputs = itemModal.querySelectorAll(".item-option__input");

let basePrice = 120;
let quantity = 1;

/* Render menu list images */
document.querySelectorAll("[data-image]").forEach((el) => {
  el.style.setProperty("background-image", `url(${[el.dataset.image]})`);
});

/* Calculate item price */

function calculateItemPrice() {
  let total = basePrice;

  optionInputs.forEach((option) => {
    if (option.checked) {
      total += Number(option.dataset.price || 0);
    }
  });

  return total;
}

/* Calculate total with quantity */

function calculateTotal() {
  return calculateItemPrice() * quantity;
}

/* Update displayed prices */

function updateItemSheet() {
  let unitPrice = calculateItemPrice();
  let totalPrice = calculateTotal();

  itemPrice.textContent = `₱${unitPrice}`;
  itemQuantity.textContent = quantity;

  addToCartText.textContent = `Add to Cart · ₱${totalPrice}`;
}

/* Update option appearance */

optionInputs.forEach((option) => {
  option.addEventListener("change", () => {
    let parent = option.closest(".item-option");

    parent.classList.toggle("is-selected", option.checked);

    updateItemSheet();
  });
});

/* Open modal */

function openItemSheet(button) {
  let menuItem = button.closest(".menu-item");

  if (!menuItem) return;

  let name = menuItem.querySelector("h3");
  let description = menuItem.querySelector("p");
  let price = menuItem.querySelector(".food-details strong");
  let imageElement = menuItem.querySelector(".food-image-placeholder");
  let imageSource = imageElement.dataset.image;

  itemTitle.textContent = name.textContent;
  itemDescription.textContent = description.textContent;

  itemImage.innerHTML = "";

  let img = document.createElement("img");
  img.src = `${imageSource}`;
  img.style.width = "100%";
  img.style.height = "auto";
  img.style.objectFit = "cover";
  img.style.display = "block";
  img.style.transform = "translateY(-120px)";

  itemImage.appendChild(img);

  basePrice = Number(price.textContent.replace(/[^\d.]/g, ""));

  quantity = 1;

  itemQuantity.textContent = quantity;

  optionInputs.forEach((option) => {
    option.checked = false;

    option.closest(".item-option").classList.remove("is-selected");
  });

  updateItemSheet();

  itemModal.classList.add("is-open");
  itemModal.setAttribute("aria-hidden", "false");

  document.body.style.overflow = "hidden";
}

/* Close modal */

function closeItemSheet() {
  itemModal.classList.remove("is-open");
  itemModal.setAttribute("aria-hidden", "true");

  document.body.style.overflow = "";
}

/* Connect existing + buttons */

document.querySelectorAll(".add-button").forEach((button) => {
  button.addEventListener("click", () => {
    openItemSheet(button);
  });
});

/* Close using handle */

itemModal
  .querySelector(".item-sheet__handle")
  .addEventListener("click", closeItemSheet);

/* Close by clicking outside the sheet */

itemModal.addEventListener("click", (event) => {
  if (event.target === itemModal) {
    closeItemSheet();
  }
});

/* Close using Escape */

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && itemModal.classList.contains("is-open")) {
    closeItemSheet();
  }
});

/* Quantity controls */

quantityMinus.addEventListener("click", () => {
  if (quantity > 1) {
    quantity--;
    updateItemSheet();
  }
});

quantityPlus.addEventListener("click", () => {
  quantity++;
  updateItemSheet();
});

/* Add to cart */

addToCartButton.addEventListener("click", () => {
  let cartItem = {
    name: itemTitle.textContent,
    basePrice,
    quantity,
    options: Array.from(optionInputs)
      .filter((option) => option.checked)
      .map((option) => ({
        name: option.closest(".item-option").querySelector(".item-option__name")
          .textContent,
        price: Number(option.dataset.price || 0),
      })),
    note: document.getElementById("itemNote").value,
    total: calculateTotal(),
  };

  /* Connect your cart functionality here */
  document.dispatchEvent(
    new CustomEvent("opennow:add-to-cart", {
      detail: cartItem,
    }),
  );

  closeItemSheet();
});
