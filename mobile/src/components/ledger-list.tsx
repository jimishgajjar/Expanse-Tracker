import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Text, TextInput } from "@/components/text";
import { filters,type EntryFilter,type activityGroups } from "../lib/activity-list";
import { colors, kit } from "../lib/theme";
import { formatDay } from "../lib/format";
import { Card, Empty, IconBubble, Segmented } from "./ui";
import { TxRow } from "./tx-row";

export function EntryFilters({value,onChange}:{value:EntryFilter;onChange:(f:EntryFilter)=>void}) {
  const names={all:"All",income:"Income",expense:"Expenses",transfer:"Transfers"};
  return <Segmented options={filters.map(f=>({value:f,label:names[f]}))} value={value} onChange={onChange} style={{marginBottom:10}}/>;
}
/** Search box over a list of entries. */
export function SearchField({value,onChange}:{value:string;onChange:(v:string)=>void}) {
  return <View style={{flexDirection:"row",alignItems:"center",gap:10,minHeight:48,paddingHorizontal:16,borderRadius:999,backgroundColor:colors.card,borderWidth:1,borderColor:colors.cardEdge}}>
    <Feather name="search" size={18} color={colors.inkSoft}/>
    <TextInput value={value} onChangeText={onChange} placeholder="Search note, category, tag…" accessibilityLabel="Search entries"
      autoCapitalize="none" returnKeyType="search" style={{flex:1,minWidth:0,fontSize:16,paddingVertical:10}}/>
    {value ? <Pressable onPress={()=>onChange("")} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search"><Feather name="x" size={18} color={colors.inkSoft}/></Pressable> : null}
  </View>;
}
export function LedgerList({groups,money,account}:{groups:ReturnType<typeof activityGroups>;
  money:{money:(n:number)=>string;signed:(n:number)=>string};account?:string}) {
  if(!groups.length) return <Empty icon="list" text="No matching activity in this period."/>;
  return <>{groups.map(([date,rows])=>{
    const net=rows.reduce((sum,r)=>r.kind==="entry"?sum+(r.value.type==="income"?r.value.amount:-r.value.amount):
      sum+(account===r.value.fromAccountId?-r.value.amount:account===r.value.toAccountId?r.value.amount:0),0);
    return <View key={date} style={{marginBottom:18}}>
      <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",gap:8,paddingHorizontal:4,marginBottom:8}}>
        <Text style={{fontSize:14,fontWeight:"600"}}>{formatDay(date)}</Text><Text style={{fontSize:14,color:colors.inkSoft,fontVariant:["tabular-nums"]}}>{money.signed(net)}</Text></View>
      <Card style={{padding:0}}>{rows.map((r,i)=><View key={r.kind+r.value.id} style={i>0?kit.divider:undefined}>
        {r.kind==="entry"?<TxRow tx={r.value} fmt={money}/>:<View style={{flexDirection:"row",alignItems:"center",gap:12,minHeight:64,paddingVertical:10,paddingHorizontal:14}}>
          <IconBubble icon="arrow-left-right" color={colors.inkSoft}/>
          <View style={{flex:1,minWidth:0}}>
            <Text style={{fontSize:15,fontWeight:"600"}}>{r.value.note || "Transfer"}</Text>
            <Text style={{fontSize:13,color:colors.inkSoft,marginTop:2}}>{r.from} → {r.to}</Text>
          </View>
          <Text style={{fontSize:15,fontWeight:"600",color:colors.inkSoft,fontVariant:["tabular-nums"]}}>{money.money(r.value.amount)}</Text>
        </View>}
      </View>)}</Card></View>;
  })}</>;
}
