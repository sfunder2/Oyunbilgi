// All gear effects are run-local. No account XP, money or persistent unlocks are awarded.
using System;
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public enum GearSlot { Weapon, Armor, Charm }

    [Serializable]
    public sealed class GearItem
    {
        public string id, title, rarity, slot, detail, visual;
        public float damage, reach, health, defense, spirit, radius;
        public GearItem(string id, string title, string rarity, GearSlot slot, string detail, string visual,
            float damage = 0, float reach = 0, float health = 0, float defense = 0, float spirit = 0, float radius = 0)
        {
            this.id = id; this.title = title; this.rarity = rarity; this.slot = slot.ToString();
            this.detail = detail; this.visual = visual;
            this.damage = damage; this.reach = reach; this.health = health; this.defense = defense;
            this.spirit = spirit; this.radius = radius;
        }
    }

    public static class ForgeGear
    {
        public static readonly GearItem Iron = new("iron", "Gözcü Bıçakları", "normal", GearSlot.Weapon, "Temel çift bıçak", "weapon_iron");
        public static readonly GearItem Scout = new("scout", "Gözcü Zırhı", "normal", GearSlot.Armor, "Temel zırh", "");
        public static readonly GearItem Empty = new("empty", "Tılsım yok", "normal", GearSlot.Charm, "Boş yuva", "");
        public static readonly GearItem Ember = new("ember", "Kor Dişleri", "rare", GearSlot.Weapon, "+5 bıçak hasarı · +0,25 m menzil", "weapon_ember", damage: 5, reach: .25f);
        public static readonly GearItem Ward = new("ward", "Yemin Omuzluğu", "rare", GearSlot.Armor, "+20 azami can · %12 hasar azaltma", "armor_ward", health: 20, defense: .12f);
        public static readonly GearItem Soul = new("soul", "Ruh Düğümü", "rare", GearSlot.Charm, "+5 ruh hasarı · +0,3 m fırtına alanı", "charm_soul", spirit: 5, radius: .3f);
        public static readonly GearItem Void = new("void", "Gece Yarıkları", "epic", GearSlot.Weapon, "+11 bıçak hasarı · +0,50 m menzil", "weapon_void", damage: 11, reach: .50f);
        public static readonly GearItem Guard = new("guard", "Gece Muhafızı Zırhı", "epic", GearSlot.Armor, "+36 azami can · %20 hasar azaltma", "armor_guard", health: 36, defense: .20f);
        public static readonly GearItem Night = new("night", "Gece Çekirdeği", "epic", GearSlot.Charm, "+11 ruh hasarı · +0,65 m fırtına alanı", "charm_night", spirit: 11, radius: .65f);

        // A different relic drops from each of the first three champion kills. These
        // only affect the active run; no XP/currency or persistent inventory is minted.
        public static readonly GearItem Dawn = new("dawn", "Şafağın Yemini", "legendary", GearSlot.Weapon, "+18 saldırı hasarı · +0,75 m menzil", "weapon_dawn", damage: 18, reach: .75f);
        public static readonly GearItem Aegis = new("aegis", "Gün Doğumu Zırhı", "legendary", GearSlot.Armor, "+52 azami can · %26 hasar azaltma", "armor_dawn", health: 52, defense: .26f);
        public static readonly GearItem Crown = new("crown", "Kadim Güneş", "legendary", GearSlot.Charm, "+17 ruh hasarı · +0,95 m fırtına alanı", "charm_dawn", spirit: 17, radius: .95f);

        public static GearItem ChampionDrop(int defeated) => defeated switch
        {
            1 => Dawn, 2 => Aegis, 3 => Crown, _ => null
        };

        // Deterministic milestone drops make the equipment loop testable and ensure earlier loot.
        // Six items maximum, each spawns exactly once; no endless equipment objects.
        public static GearItem DropAt(int kills)
        {
            switch (kills)
            {
                case 6: return Ember;
                case 14: return Ward;
                case 23: return Soul;
                case 36: return Void;
                case 50: return Guard;
                case 64: return Night;
                default: return null;
            }
        }

        public static Color Glow(GearItem item) => item.rarity == "legendary"
            ? new Color(1f, .67f, .16f) : item.rarity == "epic"
            ? new Color(.53f, .32f, 1f) : new Color(.24f, .8f, 1f);
    }

    [Serializable]
    public sealed class GearOffer
    {
        public GearItem current, offered;
        public int serial;
        public GearOffer(GearItem current, GearItem offered, int serial)
        { this.current = current; this.offered = offered; this.serial = serial; }
    }

    [Serializable]
    public sealed class GearLoadout
    {
        public GearItem weapon = ForgeGear.Iron, armor = ForgeGear.Scout, charm = ForgeGear.Empty;
        public GearItem InSlot(string slot) => slot == "Weapon" ? weapon : slot == "Armor" ? armor : charm;
        public void Equip(GearItem item)
        {
            switch (item.slot)
            {
                case "Weapon": weapon = item; break;
                case "Armor": armor = item; break;
                case "Charm": charm = item; break;
            }
        }
    }
}
